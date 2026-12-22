import { type Bucket, BUCKETS } from '@krikbuzz/shared';
import { and, eq, sum } from 'drizzle-orm';
import type { Tx } from '../db/client.js';
import { balls, predictions } from '../db/schema.js';

/** Runs in the over, extras included → its bucket. */
export function bucketFor(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/** 10 for the right bucket, 3 for the one next to it (either side), otherwise 0. */
export function pointsFor(guess: Bucket, actual: Bucket): number {
  const distance = Math.abs(BUCKETS.indexOf(guess) - BUCKETS.indexOf(actual));
  if (distance === 0) return 10;
  return distance === 1 ? 3 : 0;
}

/**
 * Gives points to every prediction for an over that just ended. Runs in the same
 * transaction as the over's last ball, so an over can't end without being scored.
 */
export async function scoreOver(tx: Tx, matchId: string, innings: number, over: number) {
  const [total] = await tx
    .select({ runs: sum(balls.runs) })
    .from(balls)
    .where(and(eq(balls.matchId, matchId), eq(balls.innings, innings), eq(balls.over, over)));
  const actual = bucketFor(Number(total?.runs ?? 0));

  // One update per bucket, however many fans predicted.
  for (const bucket of BUCKETS) {
    await tx
      .update(predictions)
      .set({ status: 'scored', points: pointsFor(bucket, actual) })
      .where(
        and(
          eq(predictions.matchId, matchId),
          eq(predictions.innings, innings),
          eq(predictions.over, over),
          eq(predictions.bucket, bucket),
          eq(predictions.status, 'pending'),
        ),
      );
  }
}

/** When an innings ends early, predictions for the overs that never came count for nothing. */
export async function voidUnplayedOvers(tx: Tx, matchId: string, innings: number) {
  await tx
    .update(predictions)
    .set({ status: 'void' })
    .where(and(eq(predictions.matchId, matchId), eq(predictions.innings, innings), eq(predictions.status, 'pending')));
}
