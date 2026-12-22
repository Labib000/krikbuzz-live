import { type BallMessage, firstInningsOfMatch, type MatchDetail } from '@krikbuzz/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';
import { noAi } from './fake-llm.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const app = createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) });
const TOTAL = 1100; // More than one database batch (1000).

beforeAll(async () => {
  await ensureMatch(db, 'demo');
  for (let i = 0; i < TOTAL; i++) await bowlNext(db, 'demo');
}, 60_000);
afterAll(async () => {
  redis.disconnect();
  await pool.end();
});

const getBalls = async (query: string) =>
  (await request(app).get(`/api/matches/demo/balls${query}`).expect(200)).body.balls as BallMessage[];

describe('GET /api/matches', () => {
  it('lists the demo match', async () => {
    const res = await request(app).get('/api/matches').expect(200);
    expect(res.body.matches).toHaveLength(1);
    expect(res.body.matches[0]).toMatchObject({ id: 'demo', status: 'live', lastSeq: TOTAL });
  });
});

describe('GET /api/matches/:id/balls', () => {
  it('returns every ball in order with no gaps, across batches', async () => {
    const balls = await getBalls('?since=0');
    expect(balls.map((b) => b.seq)).toEqual(Array.from({ length: TOTAL }, (_, i) => i + 1));
    expect(balls[0]).toMatchObject({ type: 'ball', matchId: 'demo', innings: 1, over: 1 });
  });

  it('returns only balls after since', async () => {
    expect((await getBalls(`?since=${TOTAL - 2}`)).map((b) => b.seq)).toEqual([TOTAL - 1, TOTAL]);
    expect(await getBalls(`?since=${TOTAL}`)).toEqual([]);
    expect(await getBalls('')).toHaveLength(TOTAL);
  });

  it.each(['abc', '-1', '1.5', '', '99999999999'])('rejects since=%s', async (since) => {
    await request(app).get(`/api/matches/demo/balls?since=${since}`).expect(400);
  });

  it('answers 404 for an unknown match', async () => {
    await request(app).get('/api/matches/nope/balls').expect(404);
    await request(app).get('/api/matches/nope').expect(404);
  });
});

describe('GET /api/matches/:id', () => {
  it('has a scorecard that adds up to the score', async () => {
    const { scorecard, firstSeq, innings } = (await request(app).get('/api/matches/demo').expect(200)).body as MatchDetail;
    expect(scorecard.length).toBeGreaterThan(0);
    // firstSeq is where a browser starts to load the current match.
    const current = await getBalls(`?since=${firstSeq - 1}`);
    expect(current[0]?.innings).toBe(firstInningsOfMatch(innings));
    expect((await getBalls(`?since=${firstSeq - 2}`))[0]?.innings).toBeLessThan(firstInningsOfMatch(innings));
    for (const card of scorecard) {
      const batRuns = card.batting.reduce((sum, row) => sum + row.runs, 0);
      expect(batRuns + card.extras).toBe(card.score.runs);
      expect(card.bowling.reduce((sum, row) => sum + row.runs, 0)).toBe(card.score.runs);
      expect(card.batting.filter((row) => row.out)).toHaveLength(card.score.wickets);
    }
  });
});

describe('bowlNext', () => {
  it('gives every ball its own seq when called at the same moment', async () => {
    const balls = await Promise.all(Array.from({ length: 8 }, () => bowlNext(db, 'demo')));
    expect(balls.map((b) => b.seq).sort((a, b) => a - b)).toEqual(Array.from({ length: 8 }, (_, i) => TOTAL + 1 + i));
  });
});
