import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must start with postgres://'),
    REDIS_URL: z.string().regex(/^rediss?:\/\//, 'must start with redis://'),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    // Optional: without them the AI features use their fallbacks.
    GEMINI_API_KEY: z.string().trim().default(''),
    GROQ_API_KEY: z.string().trim().default(''),
    ADMIN_EMAIL: z.email(),
    ADMIN_PASSWORD: z.string().min(8, 'must be at least 8 characters'),
  })
  // The example values are public in the repo, so they must never reach the live site.
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['JWT_SECRET', 'ADMIN_PASSWORD'] as const) {
      if (env[key].startsWith('change-me')) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'still has the example value' });
      }
    }
  });

export type Config = z.infer<typeof envSchema>;

/** Reads env vars once at startup. Throws one error listing every problem (never the values). */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment (see .env.example):\n${lines.join('\n')}`);
  }
  return result.data;
}
