import { pino } from 'pino';

/** JSON logs to stdout. Silent in tests. */
export const logger = pino({ level: process.env.NODE_ENV === 'test' ? 'silent' : 'info' });
