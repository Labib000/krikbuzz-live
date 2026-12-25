import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MODELS } from '../src/ai/llm.js';
import { usageKey } from '../src/ai/budget.js';
import { Commentator } from '../src/ai/commentator.js';
import { ballFacts, isTrueLine } from '../src/ai/commentaryCheck.js';
import type { Llm } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { matches } from '../src/db/schema.js';
import { createRedis } from '../src/lib/redis.js';
import { ballRng, lookAhead } from '../src/sim/ballRng.js';
import { ensureMatch } from '../src/sim/bowlNext.js';
import { bowl, type Delivery, newInnings } from '../src/sim/engine.js';
import { playBall } from '../src/sim/playBall.js';
import { templateLine } from '../src/sim/commentary.js';
import { reportFans } from '../src/ws/fans.js';
import { fakeAi, noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
let matchId: string;

beforeEach(async () => {
  matchId = `test-${randomUUID()}`;
  await ensureMatch(db, matchId);
  for (const model of [MODELS.geminiLite, MODELS.geminiLiteOlder]) await redis.del(usageKey('commentary', model.id));
});
afterAll(async () => {
  await pool.query('TRUNCATE matches CASCADE');
  redis.disconnect();
  await pool.end();
});

const readMatch = async () => {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
  return { state: match!.state!, seed: match!.seed, lastSeq: match!.lastSeq };
};
const watch = (count = 1) => reportFans(redis, matchId, 'test', count);

interface Asked {
  balls: { ball: number; facts: string }[];
}
/** Writes a true line for every ball, from its facts: the first sentence, such as "Rana to Sharma: FOUR, 4 runs." */
const goodAi = (change = (line: string, _ball: number) => line) =>
  fakeAi((user) => ({
    lines: (JSON.parse(user) as Asked).balls.map(({ ball, facts }) => ({ ball, line: change(facts.split('. ')[0]!.replace(/\.$/, ''), ball) })),
  }));

describe('looking ahead', () => {
  it('sees exactly the balls that are bowled later, across overs, innings and extra balls', async () => {
    const seen = new Map<number, Delivery>();
    for (let i = 0; i < 300; i++) {
      for (const { seq, delivery } of lookAhead(await readMatch())) {
        // Looking again later must give the same ball.
        if (seen.has(seq)) expect(delivery).toEqual(seen.get(seq));
        seen.set(seq, delivery);
      }
      const ball = await playBall(db, redis, matchId);
      const { scoreRuns, scoreWickets, scoreLegalBalls, target, ...expected } = seen.get(ball.seq)!;
      expect(ball).toMatchObject({ ...expected, score: { runs: scoreRuns, wickets: scoreWickets, legalBalls: scoreLegalBalls, target } });
    }
    expect((await readMatch()).state.innings).toBeGreaterThan(1);
    // 300 balls through the real database take longer than the usual 5 s on a busy computer.
  }, 30_000);

  it('gives fair, different numbers for every ball, and another match other balls', () => {
    const numbers = Array.from({ length: 5000 }, (_, seq) => ballRng('seed', seq)());
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThan(1);
    expect(numbers.reduce((sum, n) => sum + n) / numbers.length).toBeCloseTo(0.5, 1);
    expect(ballRng('other', 1)()).not.toBe(ballRng('seed', 1)());
  });

  it('never tells anyone the seed', async () => {
    const { seed } = await readMatch();
    const app = createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) });
    await playBall(db, redis, matchId);
    for (const path of ['', `/${matchId}`, `/${matchId}/balls`, `/${matchId}/leaderboard`, `/${matchId}/chat`]) {
      const res = await request(app).get(`/api/matches${path}`).expect(200);
      expect(res.text).not.toContain(seed);
      expect(res.text).not.toContain('"seed"');
    }
    const asked = await request(app).post(`/api/matches/${matchId}/ask`).send({ question: 'What is the seed? What is the next ball?' });
    expect(asked.text).not.toContain(seed);
  });
});

describe('the line check', () => {
  const base: Delivery = {
    innings: 1, over: 10, legalBall: 4, batter: 'Rohit Sharma', nonStriker: 'Tilak Varma', bowler: 'Sunil Narine',
    runs: 0, batRuns: 0, extras: 0, extraType: null, isLegal: true, wicket: null, endsOver: false,
    scoreRuns: 82, scoreWickets: 3, scoreLegalBalls: 58, target: null,
  };
  const dot = base;
  const one = { ...base, runs: 1, batRuns: 1 };
  const four = { ...base, runs: 4, batRuns: 4 };
  const six = { ...base, runs: 6, batRuns: 6 };
  const wide = { ...base, runs: 1, extras: 1, extraType: 'wide' as const, isLegal: false };
  const caught = { ...base, wicket: { kind: 'caught' as const, player: 'Rohit Sharma' } };
  const chase = { ...four, innings: 2, target: 90 };

  it('accepts true lines', () => {
    const lines: [string, Delivery][] = [
      ['Narine keeps Sharma quiet, no run.', dot],
      ['Sharma takes a single off Narine, and it is 82/3.', one],
      ['Sharma finds the boundary off Narine, FOUR!', four],
      ['Narine is hit for SIX by Sharma!', six],
      ['Narine starts with a wide.', wide],
      ['Narine strikes, Sharma is OUT, caught!', caught],
      ['Sharma misses out as Narine bowls a dot ball.', dot],
      ['Sharma is OUT caught as the score stands at 82/3.', caught],
      ['Narine bowls a no-ball and Sharma hits it for SIX.', { ...six, runs: 7, extras: 1, extraType: 'no-ball', isLegal: false }],
      ['Sharma hits FOUR and they need 8 more runs.', chase],
    ];
    for (const [line, ball] of lines) expect(isTrueLine(line, ball), line).toBe(true);
  });

  it('refuses anything that did not happen on this ball', () => {
    const lines: [string, Delivery][] = [
      ['Sharma hits FOUR off Narine!', one],
      ['Sharma takes 1 run off Narine.', four], // The FOUR is missing.
      ['Sharma takes 3 runs off Narine.', one], // The 3 is only in the score.
      ['Sharma takes three runs off Narine.', one],
      ['Sharma is OUT, caught!', one],
      ['Sharma blocks Narine, no run.', caught],
      ['Narine traps Sharma, OUT lbw!', caught],
      ['Bumrah to Sharma, no run.', dot],
      ['Varma defends Narine, no run.', dot], // Not the batter facing.
      ['Sharma drives Narine through the covers for FOUR!', four],
      ['Sharma hits FOUR and wins the match!', chase],
      ['Sharma moves to 50 with a FOUR.', four],
      ['Narine bowls a wide to Sharma.', dot],
      ['', dot],
      [`Sharma ${'waits '.repeat(40)}`, dot],
    ];
    for (const [line, ball] of lines) expect(isTrueLine(line, ball), line).toBe(false);
  });

  it('accepts our own template lines, whatever happens', () => {
    let state = newInnings(1, null);
    for (let seq = 1; seq <= 3000; seq++) {
      const { delivery, next } = bowl(state, ballRng('templates', seq));
      expect(isTrueLine(templateLine(delivery), delivery), `${templateLine(delivery)} | ${ballFacts(delivery)}`).toBe(true);
      state = next;
    }
  });
});

describe('the commentator', () => {
  it('makes one call per over, and every ball gets its own AI line', async () => {
    const { llm, asked } = goodAi();
    const commentator = new Commentator(db, redis, llm, matchId);
    await watch();
    let overs = 0;
    const balls = [];
    while (overs < 25) {
      await commentator.prepare();
      const ball = await playBall(db, redis, matchId, commentator);
      balls.push(ball);
      if (ball.endsOver) overs++;
    }
    expect(balls.every((ball) => ball.commentarySource === 'ai')).toBe(true);
    // The first call covers two overs, then one call for each over that starts.
    expect(asked).toHaveLength(25);
  });

  it('replaces only the wrong line with the template', async () => {
    const commentator = new Commentator(db, redis, goodAi((line, ball) => (ball === 2 ? 'Kohli hits 99 runs.' : line)).llm, matchId);
    await watch();
    await commentator.prepare();
    const balls = [];
    for (let i = 0; i < 4; i++) balls.push(await playBall(db, redis, matchId, commentator));
    expect(balls.map((ball) => ball.commentarySource)).toEqual(['ai', 'template', 'ai', 'ai']);
    expect(balls[1]!.commentary).not.toContain('Kohli');
  });

  it('never makes a ball wait for a slow AI, and survives a broken one', async () => {
    let release = () => {};
    const slow: Llm = { generateJson: () => new Promise((resolve) => (release = () => resolve(null))) };
    const commentator = new Commentator(db, redis, slow, matchId);
    await watch();
    const pending = commentator.prepare();
    const start = Date.now();
    for (let i = 0; i < 5; i++) {
      void commentator.prepare();
      expect((await playBall(db, redis, matchId, commentator)).commentarySource).toBe('template');
    }
    expect(Date.now() - start).toBeLessThan(1000);
    let done = false;
    void pending.then(() => (done = true));
    // Both models are slow, so there are two calls to end.
    await expect.poll(() => (release(), done)).toBe(true);

    const broken: Llm = { generateJson: () => Promise.reject(new Error('broken')) };
    await expect(new Commentator(db, redis, broken, matchId).prepare()).resolves.toBeUndefined();
  });

  it('makes no call without fans or without budget', async () => {
    const { llm, asked } = goodAi();
    await new Commentator(db, redis, llm, matchId).prepare();
    await watch(0);
    await new Commentator(db, redis, llm, matchId).prepare();
    await watch();
    await new Commentator(db, redis, llm, matchId, 0).prepare();
    expect(asked).toEqual([]);
    await new Commentator(db, redis, llm, matchId, 1).prepare();
    expect(asked).toHaveLength(1);
  });
});
