import type { Redis } from 'ioredis';

export const REPORT_MS = 5000;
/** An instance that crashed can't say goodbye, so its count stops counting after this long. */
const STALE_MS = 3 * REPORT_MS;

// One Redis hash per match: instance id → "count:time".
const key = (matchId: string) => `fans:${matchId}`;

export async function reportFans(redis: Redis, matchId: string, instanceId: string, count: number) {
  await redis.multi().hset(key(matchId), instanceId, `${count}:${Date.now()}`).expire(key(matchId), 60).exec();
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
