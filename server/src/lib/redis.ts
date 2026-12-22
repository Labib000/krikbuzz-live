import { Redis } from 'ioredis';
import { logger } from './logger.js';

export function createRedis(url: string) {
  // Fail a command after one retry instead of letting it hang while Redis is down.
  // ioredis keeps reconnecting in the background.
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  redis.on('error', (err) => logger.error({ err }, 'redis connection error'));
  return redis;
}
