import { z } from 'zod';
import { logger } from '../lib/logger.js';
import { aiCallSeconds } from '../lib/metrics.js';

// Both services accept the same (OpenAI-style) request, so one function can call either.
const URLS = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
};

export interface Model {
  provider: keyof typeof URLS;
  id: string;
  /** Settings only this model understands. */
  extra?: Record<string, unknown>;
}

export const MODELS = {
  // Groq's free tier allows about 100 requests a day for each model, so we spread the work.
  qwen: { provider: 'groq', id: 'qwen/qwen3.8-27b', extra: { reasoning_effort: 'none' } },
  gptOssSmall: { provider: 'groq', id: 'openai/gpt-oss-20b', extra: { reasoning_effort: 'low' } },
  // Gemini's free tier allows 500 requests a day for each of these. See budget.ts.
  geminiLite: { provider: 'gemini', id: 'gemini-3.5-flash-lite' },
  geminiLiteOlder: { provider: 'gemini', id: 'gemini-3.1-flash-lite' },
} satisfies Record<string, Model>;

export interface JsonRequest<T> {
  /** Tried in this order until one gives a valid answer. */
  models: Model[];
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Limit for all models together. */
  timeoutMs: number;
  /** Limit for each model, so a slow one leaves time for the next. */
  attemptMs: number;
}

export interface Llm {
  /** Returns null when no model gave a valid answer in time. Never throws, so every caller needs a fallback. */
  generateJson<T>(request: JsonRequest<T>): Promise<T | null>;
}

export class HttpLlm implements Llm {
  /** Models that reported "too many requests", and when to try them again. */
  private readonly restUntil = new Map<string, number>();

  constructor(
    private readonly keys: { groq?: string; gemini?: string },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async generateJson<T>(request: JsonRequest<T>): Promise<T | null> {
    const deadline = Date.now() + request.timeoutMs;
    for (const model of request.models) {
      const key = this.keys[model.provider];
      const timeLeft = deadline - Date.now();
      if (!key || timeLeft <= 0 || (this.restUntil.get(model.id) ?? 0) > Date.now()) continue;
      const stopTimer = aiCallSeconds.startTimer({ model: model.id });
      try {
        const reply = await this.call(model, key, request, Math.min(timeLeft, request.attemptMs));
        stopTimer({ result: 'ok' });
        return reply;
      } catch (err) {
        stopTimer({ result: err instanceof Error && err.message === 'HTTP 429' ? 'rate_limited' : 'failed' });
        // Only the message: the full error could include the fan's text.
        logger.warn({ model: model.id, reason: err instanceof Error ? err.message : 'unknown' }, 'AI model failed');
      }
    }
    return null;
  }

  private async call<T>(model: Model, key: string, request: JsonRequest<T>, timeoutMs: number): Promise<T> {
    const res = await this.fetchFn(URLS[model.provider], {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: model.id,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        // The service forces the reply into this shape. We still check it below.
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'reply', strict: true, schema: jsonSchema(request.schema) },
        },
        ...model.extra,
      }),
    });
    if (res.status === 429) {
      // Out of quota: stop asking this model for a while instead of wasting time on it.
      const seconds = Number(res.headers.get('retry-after')) || 60;
      this.restUntil.set(model.id, Date.now() + Math.min(seconds, 3600) * 1000);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return request.schema.parse(JSON.parse(body.choices?.[0]?.message?.content ?? ''));
  }
}

function jsonSchema(schema: z.ZodType) {
  const { $schema: _, ...rest } = z.toJSONSchema(schema);
  return rest;
}
