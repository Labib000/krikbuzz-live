import type { MatchEvent } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';

/** Redis channel that carries every event of a match to all server instances. */
export const matchChannel = (matchId: string) => `match:${matchId}`;

/** Sends an event to every server instance, which pass it on to their fans. Save it to the database first. */
export async function publishEvent(redis: Redis, event: MatchEvent) {
  try {
    await redis.publish(matchChannel(event.matchId), JSON.stringify(event));
  } catch (err) {
    // Nothing is lost: it is already stored. The hub finds a missing ball in the database when the next one arrives.
    logger.error({ err, type: event.type }, 'could not publish event');
  }
}
