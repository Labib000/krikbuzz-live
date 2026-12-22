import type { BallMessage } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';

/** Redis channel that carries every event of a match to all server instances. */
export const matchChannel = (matchId: string) => `match:${matchId}`;

/** Announces a stored ball to every server instance. Call it only after the ball is saved. */
export async function publishBall(redis: Redis, ball: BallMessage) {
  try {
    await redis.publish(matchChannel(ball.matchId), JSON.stringify(ball));
  } catch (err) {
    // The ball is already stored, so the hub finds it in the database when the next one arrives.
    logger.error({ err, seq: ball.seq }, 'could not publish ball');
  }
}
