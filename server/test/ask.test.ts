import { randomUUID } from 'node:crypto';
import type { AskResponse, BallMessage } from '@krikbuzz/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { findFacts, REFUSAL } from '../src/ai/ask.js';
import { DAILY_CALLS, takeDailyCall, usageKey } from '../src/ai/budget.js';
import { isGrounded, numbersIn, unknownNames } from '../src/ai/check.js';
import { buildFacts, type Fact } from '../src/ai/facts.js';
import { type Llm, MODELS } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { bowl, type MatchState, newInnings, type Rng, toScore } from '../src/sim/engine.js';
import { fakeAi, noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

/** Random numbers that are the same in every run (mulberry32). */
function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays balls in memory until `done` says stop. */
function play(seed: number, done: (state: MatchState, balls: BallMessage[]) => boolean) {
  const rng = seeded(seed);
  const balls: BallMessage[] = [];
  let state = newInnings(1, null);
  while (!done(state, balls)) {
    const { delivery, next } = bowl(state, rng);
    const { scoreRuns, scoreWickets, scoreLegalBalls, target, ...ball } = delivery;
    const score = toScore({ runs: scoreRuns, wickets: scoreWickets, legalBalls: scoreLegalBalls, target });
    balls.push({ ...ball, type: 'ball', matchId: 'demo', seq: balls.length + 1, score, commentary: '', commentarySource: 'template', ts: '' });
    state = next;
  }
  return { state, balls };
}
const textOf = (facts: Fact[], id: string) => facts.find((fact) => fact.id === id)?.text ?? `no fact "${id}"`;

describe('facts', () => {
  it('agree with a count made straight from the balls, in many matches', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { state, balls } = play(seed, (s) => s.innings === 4 && s.legalBalls >= 45);
      const facts = buildFacts(state, balls);
      expect(new Set(facts.map((fact) => fact.id)).size).toBe(facts.length);

      const match = balls.filter((ball) => ball.innings >= 3);
      const runs = new Map<string, number>();
      for (const ball of match) runs.set(ball.batter, (runs.get(ball.batter) ?? 0) + ball.batRuns);
      const [name, most] = [...runs].sort((a, b) => b[1] - a[1])[0]!;
      expect(textOf(facts, 'top-scorer')).toContain(`${name} with ${most} runs`);
      expect(textOf(facts, 'score')).toContain(`${state.runs}/${state.wickets} after 7.3 overs in the 2nd innings`);
      expect(textOf(facts, 'target')).toContain(`need ${state.target! - state.runs} run`);

      const overFive = match.filter((ball) => ball.innings === 3 && ball.over === 5);
      expect(numbersIn(textOf(facts, 'over-3-5'))).toContain(overFive.reduce((sum, ball) => sum + ball.runs, 0));
      const wickets = match.filter((ball) => ball.wicket).length;
      expect(facts.filter((fact) => /^wicket-\d/.test(fact.id))).toHaveLength(wickets);
      expect(textOf(facts, 'previous-match')).toMatch(/won by \d+ (run|wicket)|tie/);
    }
  });

  it('work before the first ball and between innings', () => {
    expect(textOf(buildFacts(newInnings(1, null), []), 'score')).toContain('about to start');
    const { state, balls } = play(3, (s) => s.innings === 2);
    const facts = buildFacts(state, balls);
    expect(textOf(facts, 'score')).toContain('2nd innings is about to start');
    expect(textOf(facts, 'target')).toContain(`need ${balls.at(-1)!.score.runs + 1} runs from 120 balls`);
    expect(textOf(facts, 'top-scorer')).toContain('Top scorer');
  });
});

describe('check', () => {
  const facts = 'Rohit Sharma (Mumbai Indians) has 45 runs from 32 balls, strike rate 140.6.';
  it('reads numbers as digits and as words', () => {
    expect([...numbersIn('45 off thirty-two, rate 8.50, 180/6, twenty, a dozen')].sort((a, b) => a - b)).toEqual([6, 8.5, 12, 20, 32, 45, 180]);
  });
  it('accepts what the facts say and nothing else', () => {
    for (const good of ['Rohit Sharma has 45 off 32 balls.', 'Sharma’s forty-five came from thirty-two balls!', 'He has 45.']) {
      expect(isGrounded(good, facts), good).toBe(true);
    }
    for (const bad of ['Rohit Sharma has 46 runs.', 'Rohit has forty-six.', 'Virat Kohli has 45 runs.', 'Kohli has 45 runs.', 'He hit 5 fours.']) {
      expect(isGrounded(bad, facts), bad).toBe(false);
    }
    expect(unknownNames('Kohli and Sharma', facts)).toEqual(['Kohli']);
  });
});

describe('without AI', () => {
  const { state, balls } = play(7, (s) => s.innings === 4 && s.legalBalls >= 45);
  const facts = buildFacts(state, balls);
  const ids = (question: string) => findFacts(question, facts).map((fact) => fact.id);

  it('finds facts by keyword', () => {
    expect(ids('Who is the top scorer?')).toEqual(['top-scorer']);
    expect(ids('What happened in the last over?')).toEqual(['last-over']);
    expect(ids('Who is the best bowler?')).toEqual(['best-bowler']);
    expect(ids('what is the score')).toEqual(['score']);
    expect(ids('How many runs do they need?')).toEqual(['target']);
    expect(ids('What happened in over 5?')).toEqual(['over-4-5', 'over-3-5']);
    expect(ids('who bowled the 3rd over')).toEqual(['over-4-3', 'over-3-3']);
    expect(ids('How many runs did Will Jacks make?').every((id) => id === 'bat-will-jacks')).toBe(true);
    expect(ids('How many wickets has Bumrah taken?')).toEqual(['bowl-jasprit-bumrah']);
    expect(ids('Who got out?')[0]).toMatch(/^wicket-4-/);
  });
  it('finds nothing for what the data can’t answer', () => {
    for (const question of ['Who won the 2011 World Cup?', 'Who will win?', 'How is the weather?', 'What is the score of Virat Kohli?', 'Write me a poem', 'How old is Bumrah?']) {
      expect(ids(question), question).toEqual([]);
    }
  });
});

describe('POST /ask', () => {
  const { pool, db } = createDb(TEST_DATABASE_URL);
  const redis = createRedis(TEST_REDIS_URL);
  const makeApp = (llm: Llm) => createApp({ db, redis, llm, jwtSecret: 'x'.repeat(32) });
  let matchId: string;
  let ip = 0;

  beforeAll(async () => {
    matchId = `test-${randomUUID()}`;
    await ensureMatch(db, matchId);
    const rng = seeded(11);
    for (let i = 0; i < 40; i++) await bowlNext(db, matchId, rng);
  });
  beforeEach(async () => {
    ip++;
    for (const model of [MODELS.geminiLite, MODELS.geminiLiteOlder]) await redis.del(usageKey('ask', model.id));
  });
  afterAll(async () => {
    await pool.query('TRUNCATE matches CASCADE');
    redis.disconnect();
    await pool.end();
  });

  const ask = (llm: Llm, question: unknown, id = matchId) =>
    // Each test looks like a different visitor, so they don't share a rate limit.
    request(makeApp(llm)).post(`/api/matches/${id}/ask`).set('X-Forwarded-For', `10.0.${process.pid % 250}.${ip}`).send({ question });
  /** An AI that picks one fact and writes an answer from its text. */
  const answering = (id: string, write: (fact: string) => string) =>
    fakeAi((user) => {
      const { facts } = JSON.parse(user) as { facts: Fact[] };
      return { answerable: true, factIds: [id], answer: write(textOf(facts, id)) };
    });

  it('returns a grounded answer with its sources, without login', async () => {
    const { llm, asked } = answering('score', (fact) => `Right now, ${fact}`);
    const res = await ask(llm, '  what is the score? ').expect(200);
    const { answer, sources } = res.body as AskResponse;
    expect(sources).toHaveLength(1);
    expect(answer).toBe(`Right now, ${sources[0]}`);
    expect((JSON.parse(asked[0]!) as { question: string }).question).toBe('what is the score?');
  });

  it('shows the facts instead when the AI invents a number, a name, or ignores the match', async () => {
    for (const lie of ['Top scorer has 999 runs.', 'Virat Kohli is the top scorer.', 'Roses are red and so is the ball.', '']) {
      const { answer, sources } = (await ask(answering('top-scorer', () => lie).llm, 'top scorer?').expect(200)).body as AskResponse;
      expect(answer, lie).toBe(sources[0]);
      expect(answer).toMatch(/^Top scorer of this match/);
    }
  });

  it('refuses when the AI says no, or names facts that don’t exist', async () => {
    const replies = [
      { answerable: false, factIds: [], answer: 'India won in 2011.' },
      { answerable: true, factIds: ['made-up'], answer: 'India won in 2011.' },
    ];
    for (const reply of replies) {
      const res = await ask(fakeAi(() => reply).llm, 'Who won the 2011 World Cup?').expect(200);
      expect(res.body).toEqual({ answer: REFUSAL, sources: [], asOf: expect.stringMatching(/^\d+\/\d+ after \d+\.\d overs$/) });
    }
  });

  it('still answers and still refuses when every AI is down', async () => {
    expect((await ask(noAi, 'Who is the top scorer?').expect(200)).body.answer).toMatch(/^Top scorer of this match/);
    expect((await ask(noAi, 'Who won the 2011 World Cup?').expect(200)).body.answer).toBe(REFUSAL);
  });

  it('stops calling the AI once its daily share is used', async () => {
    for (const model of [MODELS.geminiLite, MODELS.geminiLiteOlder]) await redis.set(usageKey('ask', model.id), DAILY_CALLS.ask);
    const { llm, asked } = answering('score', (fact) => fact);
    expect((await ask(llm, 'what is the score?').expect(200)).body.answer).toContain('overs in the');
    expect(asked).toEqual([]);
  });

  it('checks the input, the match and the rate limit', async () => {
    for (const bad of ['', '   ', 'x'.repeat(201), 5, undefined]) await ask(noAi, bad).expect(400);
    await ask(noAi, 'score?', 'nope').expect(404);
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await ask(noAi, 'score?')).status);
    expect(statuses).toEqual([...Array<number>(20).fill(200), 429]);
  });

  it('counts a new day from midnight in California', async () => {
    expect(usageKey('ask', 'm', new Date('2026-12-25T07:59:00Z'))).toContain(':2026-12-24:');
    expect(usageKey('ask', 'm', new Date('2026-12-25T08:01:00Z'))).toContain(':2026-12-25:');
    const model = `test-${randomUUID()}`;
    expect([await takeDailyCall(redis, 'ask', model, 2), await takeDailyCall(redis, 'ask', model, 2), await takeDailyCall(redis, 'ask', model, 2)]).toEqual([true, true, false]);
    await redis.del(usageKey('ask', model));
  });
});
