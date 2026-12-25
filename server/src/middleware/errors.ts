import type { ApiError } from '@krikbuzz/shared';
import { DrizzleQueryError } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../lib/logger.js';

/** Throw this from any route to send a specific status and message. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function apiNotFound(_req: Request, res: Response<ApiError>) {
  res.status(404).json({ error: 'Not found' });
}

/** Postgres: "invalid byte sequence for encoding". */
const INVALID_TEXT = '22021';

/** Drizzle wraps the real Postgres error, with its code, in `cause`. */
function databaseErrorCode(err: unknown) {
  const cause = err instanceof DrizzleQueryError ? err.cause : err;
  return (cause as { code?: unknown } | null | undefined)?.code;
}

// Express recognises an error handler by its four parameters, so `_next` has to stay.
export function errorHandler(err: unknown, _req: Request, res: Response<ApiError>, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // express.json() and the static file handler put a 4xx status on their errors (bad JSON, body too large).
  const status = (err as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: status === 413 ? 'Request body too large' : 'Bad request' });
    return;
  }
  // A NUL character is valid JSON, but Postgres can't store it in a text. No real input has one.
  if (databaseErrorCode(err) === INVALID_TEXT) {
    res.status(400).json({ error: 'Bad request' });
    return;
  }
  // Anything else is our bug: log the details, but don't show them to the caller.
  logger.error({ err }, 'unhandled error');
  res.status(500).json({ error: 'Internal server error' });
}
