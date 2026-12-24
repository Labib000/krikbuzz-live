import type { BallMessage } from '@krikbuzz/shared';
import { and, asc, desc, eq, gt, gte } from 'drizzle-orm';
import { toBallMessage } from '../sim/bowlNext.js';
import type { Db } from './client.js';
import { balls } from './schema.js';

const BATCH_SIZE = 1000;

/** Every ball after `since`, in order, one batch at a time so a long history never fills memory. */
export async function* ballsAfter(db: Db, matchId: string, since: number): AsyncGenerator<BallMessage[]> {
  let after = since;
  while (true) {
    const rows = await db
      .select()
      .from(balls)
      .where(and(eq(balls.matchId, matchId), gt(balls.seq, after)))
      .orderBy(asc(balls.seq))
      .limit(BATCH_SIZE);
    if (rows.length > 0) yield rows.map(toBallMessage);
    if (rows.length < BATCH_SIZE) return;
    after = rows.at(-1)!.seq;
  }
}

/** All balls from the given innings onwards. */
export async function ballsFromInnings(db: Db, matchId: string, innings: number): Promise<BallMessage[]> {
  const rows = await db
    .select()
    .from(balls)
    .where(and(eq(balls.matchId, matchId), gte(balls.innings, innings)))
    .orderBy(asc(balls.seq));
  return rows.map(toBallMessage);
}

/** The last ball of an innings that has at least one. It carries the final score. */
export async function lastBallOf(db: Db, matchId: string, innings: number): Promise<BallMessage> {
  const [row] = await db
    .select()
    .from(balls)
    .where(and(eq(balls.matchId, matchId), eq(balls.innings, innings)))
    .orderBy(desc(balls.seq))
    .limit(1);
  return toBallMessage(row!);
}
