import type { AiFeature, AiUsage } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';
import { type JsonRequest, type Llm, type Model, MODELS } from './llm.js';

/**
 * Both have their own free daily limit, so together they give twice as many calls.
 * Each was sometimes slow or busy when we tried them (25 Dec), and the other then answered.
 */
const GEMINI_MODELS: Model[] = [MODELS.geminiLiteOlder, MODELS.geminiLite];

/** Calls a day for each Gemini model. Each allows 500, and one feature must not use up another's share. */
export type DailyCalls = Record<AiFeature, number>;
export const DAILY_CALLS: DailyCalls = { commentary: 400, ask: 75, summary: 25 };

// Google starts counting again at midnight in California. en-CA writes dates as 2026-12-25.
const californiaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });

export const usageKey = (feature: AiFeature, modelId: string, now = new Date()) =>
  `ai-calls:${californiaDate.format(now)}:${feature}:${modelId}`;

/** Counts one call. False means this feature has used up its share of the model for today. */
export async function takeDailyCall(redis: Redis, feature: AiFeature, modelId: string, limit: number): Promise<boolean> {
  const key = usageKey(feature, modelId);
  const used = await redis.incr(key);
  if (used === 1) await redis.expire(key, 2 * 24 * 60 * 60);
  if (used <= limit) return true;
  // Not a real call, so take it back: the counter should show what was really used.
  await redis.decr(key);
  return false;
}

/** Today's calls of every feature, both models together. */
export async function readUsage(redis: Redis, dailyCalls: DailyCalls): Promise<AiUsage[]> {
  return Promise.all(
    (Object.keys(DAILY_CALLS) as AiFeature[]).map(async (feature) => {
      const counts = await redis.mget(GEMINI_MODELS.map((model) => usageKey(feature, model.id)));
      // The counter goes one too far when it refuses a call, so never show more than the limit.
      const used = counts.reduce((sum, count) => sum + Math.min(Number(count ?? 0), dailyCalls[feature]), 0);
      return { feature, used, limit: dailyCalls[feature] * GEMINI_MODELS.length };
    }),
  );
}

/** Tries both Gemini models within the daily share. Null when neither gave a valid answer. */
export async function generateWithinBudget<T>(
  llm: Llm,
  redis: Redis,
  feature: AiFeature,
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
