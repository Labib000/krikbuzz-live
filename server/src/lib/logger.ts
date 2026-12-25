import { DrizzleQueryError } from 'drizzle-orm';
import { pino, stdSerializers } from 'pino';

/**
 * How errors are written to the log. The message of a failed query holds every value in it, for example
 * the email and the password hash of a signup, so for those we only keep the SQL and what went wrong.
 */
export function errorForLog(err: Error) {
  if (!(err instanceof DrizzleQueryError)) return stdSerializers.err(err);
  const cause = err.cause as (Error & { code?: string }) | undefined;
  return { type: err.name, query: err.query, message: cause?.message, code: cause?.code, stack: cause?.stack };
}

/** JSON logs to stdout. Silent in tests. */
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  serializers: { err: errorForLog },
});
