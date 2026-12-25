import type { AdminStatus } from '@krikbuzz/shared';
import { isNotNull } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { type DailyCalls, readUsage } from '../ai/budget.js';
import type { Db } from '../db/client.js';
import { chatMessages, predictions, users } from '../db/schema.js';
import { fansOnline } from '../ws/fans.js';

/** The numbers for the overview. Asked at the same time, because none of them needs another one. */
export async function readStatus(db: Db, redis: Redis, dailyCalls: DailyCalls): Promise<AdminStatus> {
  const [fans, ai, allUsers, banned, allPredictions, messages] = await Promise.all([
    fansOnline(redis, 'demo'),
    readUsage(redis, dailyCalls),
    db.$count(users),
    db.$count(users, isNotNull(users.chatBannedAt)),
    db.$count(predictions),
    db.$count(chatMessages),
  ]);
  return { fansOnline: fans, users: allUsers, banned, predictions: allPredictions, messages, ai };
}
