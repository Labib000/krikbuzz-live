import type { FansPoint } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';

export const REPORT_MS = 5000;
/** An instance that crashed can't say goodbye, so its count stops counting after this long. */
const STALE_MS = 3 * REPORT_MS;

// One Redis hash per match: instance id → "count:time".
const key = (matchId: string) => `fans:${matchId}`;

export async function reportFans(redis: Redis, matchId: string, instanceId: string, count: number) {
  await redis.multi().hset(key(matchId), instanceId, `${count}:${Date.now()}`).expire(key(matchId), 60).exec();
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const historyKey = (matchId: string) => `fans-history:${matchId}`;

/** Remembers the number of fans once a minute, for the graph. All instances call this; the first one each minute does it. */
export async function rememberFans(redis: Redis, matchId: string, now = Date.now()) {
  const minute = now - (now % MINUTE_MS);
  const isFirst = await redis.set(`fans-minute:${matchId}:${minute}`, 1, 'EX', 120, 'NX');
  if (!isFirst) return;
  const fans = await fansOnline(redis, matchId);
  // A sorted set, ordered by time. That makes it easy to drop everything older than a day.
  await redis
    .multi()
    .zadd(historyKey(matchId), minute, `${minute}:${fans}`)
    .zremrangebyscore(historyKey(matchId), 0, now - DAY_MS)
    .expire(historyKey(matchId), DAY_MS / 1000)
    .exec();
}

const SLOT_MS = 15 * MINUTE_MS;

/** The most fans at once in each quarter of an hour of the last day. A quarter without a count had nobody watching. */
export async function fansHistory(redis: Redis, matchId: string, now = Date.now()): Promise<FansPoint[]> {
  const slotOf = (time: number) => time - (time % SLOT_MS);
  const most = new Map<number, number>();
  for (const value of await redis.zrangebyscore(historyKey(matchId), now - DAY_MS, now)) {
    const [minute = 0, fans = 0] = value.split(':').map(Number);
    most.set(slotOf(minute), Math.max(fans, most.get(slotOf(minute)) ?? 0));
  }
  const points: FansPoint[] = [];
  if (most.size === 0) return points;
  for (let slot = Math.min(...most.keys()); slot <= now; slot += SLOT_MS) {
    points.push({ at: new Date(slot).toISOString(), fans: most.get(slot) ?? 0 });
  }
  return points;
}

/** Fans watching a match, on all server instances together. */
export async function fansOnline(redis: Redis, matchId: string): Promise<number> {
  let total = 0;
  for (const value of await redis.hvals(key(matchId))) {
    const [count = 0, time = 0] = value.split(':').map(Number);
    if (Date.now() - time < STALE_MS) total += count;
  }
  return total;
}
