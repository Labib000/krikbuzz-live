import type { Redis } from 'ioredis';
import { type JsonRequest, type Llm, type Model, MODELS } from './llm.js';

/**
 * Both have their own free daily limit, so together they give twice as many calls.
 * Each was sometimes slow or busy when we tried them (25 Dec), and the other then answered.
 */
const GEMINI_MODELS: Model[] = [MODELS.geminiLiteOlder, MODELS.geminiLite];

/** Calls a day for each Gemini model. Each allows 500, and one feature must not use up another's share. */
export const DAILY_CALLS = { commentary: 400, ask: 75, summary: 25 };
export type Feature = keyof typeof DAILY_CALLS;

// Google starts counting again at midnight in California. en-CA writes dates as 2026-12-25.
const californiaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });

export const usageKey = (feature: Feature, modelId: string, now = new Date()) =>
  `ai-calls:${californiaDate.format(now)}:${feature}:${modelId}`;

/** Counts one call. False means this feature has used up its share of the model for today. */
export async function takeDailyCall(redis: Redis, feature: Feature, modelId: string, limit: number): Promise<boolean> {
  const key = usageKey(feature, modelId);
  const used = await redis.incr(key);
  if (used === 1) await redis.expire(key, 2 * 24 * 60 * 60);
  if (used <= limit) return true;
  // Not a real call, so take it back: the counter should show what was really used.
  await redis.decr(key);
  return false;
}

/** Tries both Gemini models within the daily share. Null when neither gave a valid answer. */
export async function generateWithinBudget<T>(
  llm: Llm,
  redis: Redis,
  feature: Feature,
  request: Omit<JsonRequest<T>, 'models' | 'timeoutMs'>,
  dailyCalls = DAILY_CALLS[feature],
): Promise<T | null> {
  for (const model of GEMINI_MODELS) {
    if (!(await takeDailyCall(redis, feature, model.id, dailyCalls))) continue;
    const reply = await llm.generateJson({ ...request, models: [model], timeoutMs: request.attemptMs });
    if (reply) return reply;
  }
  return null;
}
