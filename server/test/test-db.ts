// A separate database, so tests never touch your local match data. Needs `npm run infra:up`.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://krikbuzz:krikbuzz@localhost:5432/krikbuzz_test';
export const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6380';
