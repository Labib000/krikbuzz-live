import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { type BallMessage, BUCKETS, type InningsCard, type MatchDetail, type MatchSummary } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { ballsAfter, ballsFromInnings } from '../db/balls.js';
import type { Db } from '../db/client.js';
import { matches } from '../db/schema.js';
import { logger } from '../lib/logger.js';
import { parseBody } from '../lib/parseBody.js';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { getLeaderboard } from '../predictions/leaderboard.js';
import { myPredictions, savePrediction } from '../predictions/predictions.js';
import { newInnings, OVERS_PER_INNINGS, toScore } from '../sim/engine.js';
import { playBall } from '../sim/playBall.js';
import { buildInningsCard } from '../sim/scorecard.js';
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

/** Extra balls to bowl right now. One over's worth at most. */
const simulateSchema = z.object({ balls: z.number().int().min(1).max(6).default(1) });

export function createMatchesRouter(db: Db, redis: Redis, jwtSecret: string) {
  const router = Router();

  async function findMatch(id: string) {
    const [match] = await db.select().from(matches).where(eq(matches.id, id));
    if (!match) throw new HttpError(404, 'Match not found');
    return match;
  }

  router.get('/', async (_req, res) => {
    const rows = await db.select().from(matches);
    res.json({ matches: rows.map(toSummary) });
  });

  router.get('/:id', async (req, res) => {
    const summary = toSummary(await findMatch(req.params.id));
    // A match is an odd innings and the even one after it.
    const firstInnings = summary.innings % 2 === 1 ? summary.innings : summary.innings - 1;
    const all = await ballsFromInnings(db, summary.id, firstInnings);
    const scorecard = [firstInnings, firstInnings + 1]
      .map((innings) => buildInningsCard(all.filter((ball) => ball.innings === innings)))
      .filter((card): card is InningsCard => card !== null);
    res.json({ ...summary, scorecard } satisfies MatchDetail);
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

  /** Admin only: bowls extra balls at once, on top of the normal ball every 2.5 s. */
  router.post('/:id/simulate', requireAuth(db, jwtSecret), requireAdmin, async (req, res) => {
    const { balls: count } = parseBody(simulateSchema, req.body);
    const match = await findMatch(String(req.params.id));
    const bowled: BallMessage[] = [];
    // Safe on any instance, even while the simulator bowls: each ball locks the match row.
    for (let i = 0; i < count; i++) {
      bowled.push(await playBall(db, redis, match.id));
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
