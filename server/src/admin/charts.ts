import { type ActivityPoint, type AdminCharts, BUCKETS, type ChartRange, type OverPoint, type PickPoint } from '@krikbuzz/shared';
import { and, asc, desc, eq, gte, sql, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Redis } from 'ioredis';
import type { Db } from '../db/client.js';
import { balls, chatMessages, predictions, users } from '../db/schema.js';
import { fansHistory } from '../ws/fans.js';

const MATCH_ID = 'demo';
const HOUR_MS = 60 * 60 * 1000;
/** How long one step of the graph is, and how many steps there are. The last one is still going on. */
const RANGES: Record<ChartRange, { stepMs: number; steps: number }> = {
  '24h': { stepMs: HOUR_MS, steps: 24 },
  '7d': { stepMs: 24 * HOUR_MS, steps: 7 },
};

/**
 * `offset` is how many minutes the admin's clock is ahead of UTC: 330 in India. Without it "today" would start
 * at 5:30 in the morning there.
 */
export async function readCharts(db: Db, redis: Redis, range: ChartRange, offset: number, now = Date.now()): Promise<AdminCharts> {
  const { stepMs, steps } = RANGES[range];
  const offsetMs = offset * 60_000;
  // The start of the current hour or day on the admin's clock, and from there back to the first step.
  const localNow = now + offsetMs;
  const first = localNow - (localNow % stepMs) - (steps - 1) * stepMs;
  const since = new Date(first - offsetMs);

  /** Rows per step, as a map from step number to count. */
  async function countSteps(table: PgTable, createdAt: PgColumn) {
    const step = sql<number>`floor(extract(epoch from ${createdAt} - ${since.toISOString()}::timestamptz) * 1000 / ${stepMs}::float8)::int`;
    // "group by 1" is the first column. Writing the sum again would send its values a second time.
    const rows = await db.select({ step, count: countAll }).from(table).where(gte(createdAt, since)).groupBy(sql`1`);
    return new Map(rows.map((row) => [row.step, row.count]));
  }

  const [predicted, written, joined, picks, overs, fans] = await Promise.all([
    countSteps(predictions, predictions.createdAt),
    countSteps(chatMessages, chatMessages.createdAt),
    countSteps(users, users.createdAt),
    readPicks(db, since),
    readOvers(db),
    fansHistory(redis, MATCH_ID, now),
  ]);
  const activity = Array.from({ length: steps }, (_, step): ActivityPoint => ({
    at: new Date(first + step * stepMs).toISOString().slice(0, 16),
    predictions: predicted.get(step) ?? 0,
    messages: written.get(step) ?? 0,
    users: joined.get(step) ?? 0,
  }));
  return { activity, picks, overs, fans };
}

const countAll: SQL<number> = sql<number>`count(*)::int`;

async function readPicks(db: Db, since: Date): Promise<PickPoint[]> {
  const rows = await db
    .select({ bucket: predictions.bucket, picks: countAll, exact: sql<number>`(count(*) filter (where ${predictions.points} = 10))::int` })
    .from(predictions)
    .where(gte(predictions.createdAt, since))
    .groupBy(predictions.bucket);
  // All three, in order, also when nobody chose one of them.
  return BUCKETS.map((bucket) => rows.find((row) => row.bucket === bucket) ?? { bucket, picks: 0, exact: 0 });
}

async function readOvers(db: Db): Promise<OverPoint[]> {
  const [last] = await db.select({ innings: balls.innings }).from(balls).where(eq(balls.matchId, MATCH_ID)).orderBy(desc(balls.seq)).limit(1);
  if (!last) return [];
  return db
    .select({ over: balls.over, runs: sql<number>`sum(${balls.runs})::int`, wickets: sql<number>`count(${balls.wicket})::int` })
    .from(balls)
    .where(and(eq(balls.matchId, MATCH_ID), eq(balls.innings, last.innings)))
    .groupBy(balls.over)
    .orderBy(asc(balls.over));
}
