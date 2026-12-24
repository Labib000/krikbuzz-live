import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

// One sorted set per key, holding the time of each recent request. Redis runs the script as
// one step, so requests sent at the same moment, even to different servers, are counted correctly.
const TAKE = `
local t = redis.call('time')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local window = tonumber(ARGV[1])
redis.call('zremrangebyscore', KEYS[1], '-inf', now - window)
if redis.call('zcard', KEYS[1]) >= tonumber(ARGV[2]) then
  local oldest = redis.call('zrange', KEYS[1], 0, 0, 'WITHSCORES')
  return oldest[2] + window - now
end
redis.call('zadd', KEYS[1], now, ARGV[3])
redis.call('pexpire', KEYS[1], window)
return 0`;

/** Sliding window: at most `limit` per `windowMs`. Returns 0 if allowed, otherwise how many ms to wait. */
export async function takeSlot(redis: Redis, key: string, limit: number, windowMs: number): Promise<number> {
  return Number(await redis.eval(TAKE, 1, key, windowMs, limit, randomUUID()));
}
