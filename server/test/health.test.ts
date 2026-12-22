import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { TEST_DATABASE_URL } from './test-db.js';

const { db } = createDb(TEST_DATABASE_URL);

describe('GET /api/health', () => {
  it('returns status ok', async () => {
    const res = await request(createApp({ db })).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
