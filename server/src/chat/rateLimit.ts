import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

export const CHAT_LIMIT = 5;
export const CHAT_WINDOW_MS = 10_000;

// One sorted set per fan, holding the time of each recent message. Redis runs the script as
// one step, so messages sent at the same moment, even to different servers, are counted correctly.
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

/** Counts one message. Returns 0 if it is allowed, otherwise how many ms the fan must wait. */
export async function takeChatSlot(redis: Redis, userId: number, windowMs = CHAT_WINDOW_MS): Promise<number> {
  return Number(await redis.eval(TAKE, 1, `chat-rate:${userId}`, windowMs, CHAT_LIMIT, randomUUID()));
}
