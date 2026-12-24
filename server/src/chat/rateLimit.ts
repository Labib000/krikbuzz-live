import type { Redis } from 'ioredis';
import { takeSlot } from '../lib/rateLimit.js';

export const CHAT_LIMIT = 5;
export const CHAT_WINDOW_MS = 10_000;

/** Counts one message. Returns 0 if it is allowed, otherwise how many ms the fan must wait. */
export function takeChatSlot(redis: Redis, userId: number, windowMs = CHAT_WINDOW_MS): Promise<number> {
  return takeSlot(redis, `chat-rate:${userId}`, CHAT_LIMIT, windowMs);
}
