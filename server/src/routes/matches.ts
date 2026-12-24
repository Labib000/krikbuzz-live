import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  type BallMessage,
  BUCKETS,
  buildInningsCard,
  firstInningsOfMatch,
  type InningsCard,
  type MatchDetail,
  type MatchSummary,
} from '@krikbuzz/shared';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Commentator } from '../ai/commentator.js';
import { latestSummaries } from '../ai/summary.js';
import { ballsAfter, ballsFromInnings } from '../db/balls.js';
import type { Db } from '../db/client.js';
import { getMatch } from '../db/matches.js';
import { matches } from '../db/schema.js';
import { logger } from '../lib/logger.js';
import { parseBody } from '../lib/parseBody.js';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { getLeaderboard } from '../predictions/leaderboard.js';
import { myPredictions, savePrediction, votesFor } from '../predictions/predictions.js';
import { newInnings, OVERS_PER_INNINGS, toScore } from '../sim/engine.js';
import { playBall } from '../sim/playBall.js';
import { teamsFor } from '../sim/teams.js';

/** `since` arrives as text. Whole numbers only, up to the largest Postgres integer. */
export const sinceSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().max(2_147_483_647));

function toSummary(match: typeof matches.$inferSelect): MatchSummary {
  const state = match.state ?? newInnings(1, null);
  const { batting, bowling } = teamsFor(state.innings);
  return {
    id: match.id,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    lastSeq: match.lastSeq,
    innings: state.innings,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    score: toScore(state),
  };
}

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2_147_483_647),
  over: z.number().int().min(1).max(OVERS_PER_INNINGS),
  bucket: z.enum(BUCKETS),
});

/** Which over the votes are for. Query values arrive as text. */
const votesQuerySchema = z.object({
  innings: z.coerce.number().int().min(1).max(2_147_483_647),
  over: z.coerce.number().int().min(1).max(OVERS_PER_INNINGS),
});

/** Extra balls to bowl right now. One over's worth at most. */
const simulateSchema = z.object({ balls: z.number().int().min(1).max(6).default(1) });

export function createMatchesRouter(db: Db, redis: Redis, jwtSecret: string, commentator?: Commentator) {
  const router = Router();

  const findMatch = (id: string) => getMatch(db, id);

  router.get('/', async (_req, res) => {
    const rows = await db.select().from(matches);
    res.json({ matches: rows.map(toSummary) });
  });

  router.get('/:id', async (req, res) => {
    const summary = toSummary(await findMatch(req.params.id));
    const firstInnings = firstInningsOfMatch(summary.innings);
    const all = await ballsFromInnings(db, summary.id, firstInnings);
    const scorecard = [firstInnings, firstInnings + 1]
      .map((innings) => buildInningsCard(all.filter((ball) => ball.innings === innings), teamsFor(innings).batting.name))
      .filter((card): card is InningsCard => card !== null);
    const firstSeq = all[0]?.seq ?? summary.lastSeq + 1;
    res.json({ ...summary, firstSeq, scorecard } satisfies MatchDetail);
  });

  router.get('/:id/balls', async (req, res) => {
    const since = sinceSchema.safeParse(req.query.since ?? '0');
    if (!since.success) throw new HttpError(400, 'since must be a whole number, 0 or more');
    const match = await findMatch(req.params.id);

    // Read the first batch before replying, so a database error can still become a proper 500.
    const batches = ballsAfter(db, match.id, since.data);
    const first = await batches.next();
    res.type('json');
    try {
      // pipeline() slows down for slow readers and stops if the fan disconnects.
      await pipeline(Readable.from(ballsJson(first.done ? [] : first.value, batches)), res);
    } catch (err) {
      // Part of the reply is already sent, so it can't become an error page. The connection is closed.
      logger.warn({ err }, 'balls response stopped early');
    }
  });

  router.get('/:id/leaderboard', async (req, res) => {
    const match = await findMatch(req.params.id);
    res.json({ leaderboard: await getLeaderboard(db, match.id) });
  });

  /** The two innings that ended last, newest first. */
  router.get('/:id/summaries', async (req, res) => {
    const match = await findMatch(req.params.id);
    res.json({ summaries: await latestSummaries(db, match.id) });
  });

  router.post('/:id/predictions', requireAuth(db, jwtSecret), async (req, res) => {
    const input = parseBody(predictionSchema, req.body);
    const prediction = await savePrediction(db, { ...input, userId: currentUser(res).id, matchId: String(req.params.id) });
    res.status(201).json({ prediction });
  });

  /** The logged-in fan's own latest predictions. */
  router.get('/:id/predictions/me', requireAuth(db, jwtSecret), async (req, res) => {
    const match = await findMatch(String(req.params.id));
    res.json({ predictions: await myPredictions(db, match.id, currentUser(res).id) });
  });

  /** How all fans voted on an over. 403 until this fan has voted on it too. */
  router.get('/:id/predictions/votes', requireAuth(db, jwtSecret), async (req, res) => {
    const { innings, over } = parseBody(votesQuerySchema, req.query);
    const match = await findMatch(String(req.params.id));
    res.json({ votes: await votesFor(db, match.id, currentUser(res).id, innings, over) });
  });

  /** Admin only: bowls extra balls at once, on top of the normal ball every 2.5 s. */
  router.post('/:id/simulate', requireAuth(db, jwtSecret), requireAdmin, async (req, res) => {
    const { balls: count } = parseBody(simulateSchema, req.body);
    const match = await findMatch(String(req.params.id));
    const bowled: BallMessage[] = [];
    // Safe on any instance, even while the simulator bowls: each ball locks the match row.
    for (let i = 0; i < count; i++) {
      bowled.push(await playBall(db, redis, match.id, commentator));
    }
    res.json({ balls: bowled });
  });

  return router;
}

/** Writes { "balls": [...] } piece by piece. */
async function* ballsJson(first: BallMessage[], rest: AsyncGenerator<BallMessage[]>) {
  yield '{"balls":[';
  yield first.map((ball) => JSON.stringify(ball)).join(',');
  for await (const batch of rest) yield `,${batch.map((ball) => JSON.stringify(ball)).join(',')}`;
  yield ']}';
}
