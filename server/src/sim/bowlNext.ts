import type { BallMessage } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { balls, matches } from '../db/schema.js';
import { scoreOver, voidUnplayedOvers } from '../predictions/scoring.js';
import { ballRng } from './ballRng.js';
import { templateLine } from './commentary.js';
import { bowl, newInnings, type Rng, toScore } from './engine.js';
import { TEAMS } from './teams.js';

type BallRow = typeof balls.$inferSelect;

/** Database row → the JSON that fans receive. */
export function toBallMessage(row: BallRow): BallMessage {
  return {
    type: 'ball',
    matchId: row.matchId,
    seq: row.seq,
    innings: row.innings,
    over: row.over,
    legalBall: row.legalBall,
    batter: row.batter,
    nonStriker: row.nonStriker,
    bowler: row.bowler,
    runs: row.runs,
    batRuns: row.batRuns,
    extras: row.extras,
    extraType: row.extraType,
    isLegal: row.isLegal,
    wicket: row.wicket,
    endsOver: row.endsOver,
    score: toScore({
      runs: row.scoreRuns,
      wickets: row.scoreWickets,
      legalBalls: row.scoreLegalBalls,
      target: row.target,
    }),
    commentary: row.commentary,
    commentarySource: row.commentarySource,
    ts: row.createdAt.toISOString(),
  };
}

/** Creates the match the first time the server ever runs. Later starts only update the team names. */
export async function ensureMatch(db: Db, matchId: string) {
  const names = { teamA: TEAMS.A.name, teamB: TEAMS.B.name };
  await db
    .insert(matches)
    .values({ id: matchId, ...names, state: newInnings(1, null) })
    .onConflictDoUpdate({ target: matches.id, set: names });
}

/**
 * Bowls and stores one ball. The state is read from the database every time, so
 * nothing is lost in a restart. The ball, the new state and any prediction points
 * are saved in one transaction: all are stored, or none is.
 * `lineFor` looks up a prepared AI line. It must answer at once, because the ball waits for it.
 * Tests pass `rng` to choose what happens.
 */
export async function bowlNext(
  db: Db,
  matchId: string,
  rng?: Rng,
  lineFor?: (seq: number) => string | undefined,
): Promise<BallMessage> {
  return db.transaction(async (tx) => {
    // FOR UPDATE locks the row, so a second caller waits here and then sees the new seq.
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for('update');
    if (!match?.state) throw new Error(`Match ${matchId} is not set up`);

    const seq = match.lastSeq + 1;
    const { delivery, next } = bowl(match.state, rng ?? ballRng(match.seed, seq));
    const aiLine = lineFor?.(seq);
    const [row] = await tx
      .insert(balls)
      .values({
        ...delivery,
        matchId,
        seq,
        commentary: aiLine ?? templateLine(delivery),
        commentarySource: aiLine ? 'ai' : 'template',
        createdAt: new Date(),
      })
      .returning();
    await tx.update(matches).set({ lastSeq: seq, state: next }).where(eq(matches.id, matchId));
    if (delivery.endsOver) {
      await scoreOver(tx, matchId, delivery.innings, delivery.over);
      if (next.innings !== delivery.innings) await voidUnplayedOvers(tx, matchId, delivery.innings);
    }
    return toBallMessage(row!);
  });
}
