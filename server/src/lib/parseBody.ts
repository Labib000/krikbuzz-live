import type { z } from 'zod';
import { HttpError } from '../middleware/errors.js';

/** Checks a request body or query. Bad input becomes a 400 that names the first problem. */
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  // Express leaves the body undefined when none was sent.
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join('.');
  throw new HttpError(400, field ? `${field}: ${issue.message}` : issue.message);
}
