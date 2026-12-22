import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';
import { noAi } from './fake-llm.js';

const { db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
afterAll(() => redis.disconnect());

describe('GET /api/health', () => {
  it('returns status ok', async () => {
    const res = await request(createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) })).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
