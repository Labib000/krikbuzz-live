// Separate databases, so tests never touch your local match data. Needs `npm run infra:up`.
export const BASE_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://krikbuzz:krikbuzz@localhost:5432/krikbuzz_test';

/** Test files run in parallel. Each worker (1, 2, ...) has its own database, so they can't disturb each other. */
export const WORKERS = 4;
export const workerDatabaseUrl = (worker: number | string) => `${BASE_DATABASE_URL}_${worker}`;
export const TEST_DATABASE_URL = workerDatabaseUrl(process.env.VITEST_POOL_ID ?? 1);
/** Redis has 16 numbered databases. Workers use 1 to 4. Your local app uses 0, so tests never touch its AI call counters. */
export const TEST_REDIS_URL = `${process.env.TEST_REDIS_URL ?? 'redis://localhost:6380'}/${process.env.VITEST_POOL_ID ?? 1}`;
