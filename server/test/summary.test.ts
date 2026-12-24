import { randomUUID } from 'node:crypto';
import type { BallMessage, InningsSummary, MatchEvent } from '@krikbuzz/shared';
import { buildInningsCard } from '@krikbuzz/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { usageKey } from '../src/ai/budget.js';
import type { Fact } from '../src/ai/facts.js';
import { summaryFacts } from '../src/ai/facts.js';
import { type Llm, MODELS } from '../src/ai/llm.js';
import { combine, Summariser, toHighlight } from '../src/ai/summary.js';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { ballRng } from '../src/sim/ballRng.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { bowl, newInnings, type Rng, toScore } from '../src/sim/engine.js';
import { matchChannel } from '../src/sim/publish.js';
import { Simulator } from '../src/sim/runner.js';
import { reportFans } from '../src/ws/fans.js';
import { fakeAi, noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

/** Plays one whole match in memory. `rngFor` can force outcomes. */
function playMatch(rngFor: (seq: number) => Rng) {
  const innings: [BallMessage[], BallMessage[]] = [[], []];
  let state = newInnings(1, null);
  for (let seq = 1; state.innings < 3; seq++) {
    const { delivery, next } = bowl(state, rngFor(seq));
    const { scoreRuns, scoreWickets, scoreLegalBalls, target, ...ball } = delivery;
    const score = toScore({ runs: scoreRuns, wickets: scoreWickets, legalBalls: scoreLegalBalls, target });
    innings[delivery.innings - 1]!.push({ ...ball, type: 'ball', matchId: 'demo', seq, score, commentary: '', commentarySource: 'template', ts: '' });
    state = next;
  }
  return innings;
}
const textOf = (facts: Fact[], id: string) => facts.find((fact) => fact.id === id)?.text ?? `no fact "${id}"`;
const [first, second] = playMatch((seq) => ballRng('summary', seq));

describe('facts and fallback', () => {
  it('agree with the scorecard in many matches, with 3 different highlights each', () => {
    for (let i = 0; i < 40; i++) {
      const [one, two] = playMatch((seq) => ballRng(`match-${i}`, seq));
      for (const [balls, before] of [[one, []], [two, one]] as const) {
        const card = buildInningsCard(balls, '')!;
        const most = Math.max(...card.batting.map((row) => row.runs));
        expect(textOf(summaryFacts(balls, [...before]), 'top-scorer')).toContain(`with ${most} run`);
        const { summary, highlights, source } = combine(null, balls, [...before]);
        expect(summary).toContain(`${card.score.runs}/${card.score.wickets} in ${card.score.overs} overs`);
        expect(new Set(highlights).size).toBe(3);
        expect(highlights[0]).toContain(`made ${most} run`);
        expect(source).toBe('template');
      }
      const lead = two.at(-1)!.score.runs - one.at(-1)!.score.runs;
      const winner = lead > 0 ? /Kolkata Knight Riders won by \d+ wicket/ : lead < 0 ? /Mumbai Indians won by \d+ run/ : /tie/;
      expect(combine(null, two, one).summary).toMatch(winner);
    }
  });

  it('work when everyone is out for 0, and when no wicket falls', () => {
    const [allOut] = playMatch((seq) => (seq <= 10 ? () => 0.93 : ballRng('x', seq)));
    expect(allOut.at(-1)!.score).toMatchObject({ runs: 0, wickets: 10 });
    expect(new Set(combine(null, allOut, []).highlights).size).toBe(3);
    const [noWicket] = playMatch((seq) => (seq <= 120 ? () => 0.5 : ballRng('x', seq)));
    expect(noWicket.at(-1)!.score.wickets).toBe(0);
    expect(new Set(combine(null, noWicket, []).highlights).size).toBe(3);
  });
});

describe('the face next to a highlight', () => {
  it.each([
    ['Rohit Sharma made 85 runs.', 'Rohit Sharma', 'Mumbai Indians'],
    ['Narine took 3 wickets, among them Sharma.', 'Sunil Narine', 'Kolkata Knight Riders'],
    ['Quinton de Kock hit 3 sixes.', 'Quinton de Kock', 'Mumbai Indians'],
    ['Arshdeep Singh gave away 9 runs.', 'Arshdeep Singh', 'Mumbai Indians'],
    ['Rinku Singh hit 2 fours.', 'Rinku Singh', 'Kolkata Knight Riders'],
    ['Over 4, bowled by Sunil Narine, went for 16 runs.', null, null],
    ['Mumbai Indians hit 12 fours.', null, null],
  ])('%s', (text, player, team) => {
    expect(toHighlight(text, 1)).toEqual({ text, player, team });
  });
});

describe('checking the AI', () => {
  const facts = summaryFacts(second, first);
  const as = (id: string, text = textOf(facts, id)) => ({ text, factIds: [id] });
  const good = { summary: as('result'), highlights: [as('top-scorer'), as('best-bowler'), as('biggest-over')] };

  it('keeps true texts', () => {
    const texts = combine(good, second, first);
    expect(texts).toEqual({ summary: good.summary.text, highlights: good.highlights.map((h) => h.text), source: 'ai' });
  });

  it('replaces only the wrong ones, and never repeats itself', () => {
    const wrong = [
      as('top-scorer', 'Virat Kohli made 99 runs.'),
      as('best-bowler', `${textOf(facts, 'best-bowler')} 777`),
      as('top-scorer', textOf(facts, 'top-scorer').replace('Top scorer', 'Six through the covers, top scorer')),
      as('made-up', 'Over 3 was good.'),
      as('innings-2', `${textOf(facts, 'innings-2')} It was their second innings.`),
      good.highlights[1]!, // Said already.
    ];
    for (const bad of wrong) {
      const { highlights } = combine({ ...good, highlights: [good.highlights[1]!, bad, good.highlights[2]!] }, second, first);
      expect(new Set(highlights).size, bad.text).toBe(3);
      expect(highlights).toEqual(expect.arrayContaining([good.highlights[1]!.text, good.highlights[2]!.text]));
      expect(highlights.filter((text) => text === bad.text).length).toBe(bad === good.highlights[1] ? 1 : 0);
    }
  });

  it('doesn’t believe a winner without the result', () => {
    const text = 'Mumbai Indians won the match.';
    expect(combine({ ...good, summary: as(`innings-2`, text) }, second, first).summary).not.toBe(text);
  });

  it('copes with too few and too many highlights', () => {
    expect(combine({ ...good, highlights: [] }, second, first).highlights).toHaveLength(3);
    expect(combine({ ...good, highlights: [...good.highlights, as('extras-2')] }, second, first).highlights).toHaveLength(3);
  });
});

describe('the summariser', () => {
  const { pool, db } = createDb(TEST_DATABASE_URL);
  const redis = createRedis(TEST_REDIS_URL);
  const subscriber = createRedis(TEST_REDIS_URL);
  const events: MatchEvent[] = [];
  let matchId: string;

  beforeAll(() => {
    subscriber.on('message', (_channel, text) => events.push(JSON.parse(text) as MatchEvent));
  });
  beforeEach(async () => {
    matchId = `test-${randomUUID()}`;
    await ensureMatch(db, matchId);
    // Ten wickets in a row: the shortest possible innings.
    for (let i = 0; i < 11; i++) await bowlNext(db, matchId, () => 0.93);
    events.length = 0;
    await subscriber.subscribe(matchChannel(matchId));
    await reportFans(redis, matchId, 'test', 1);
    for (const model of [MODELS.geminiLite, MODELS.geminiLiteOlder]) await redis.del(usageKey('summary', model.id));
  });
  afterAll(async () => {
    await pool.query('TRUNCATE matches CASCADE');
    redis.disconnect();
    subscriber.disconnect();
    await pool.end();
  });
  const get = async (id = matchId, status = 200) =>
    (await request(createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) })).get(`/api/matches/${id}/summaries`).expect(status)).body
      .summaries as InningsSummary[];
  const goodAi = () =>
    fakeAi((user) => {
      const { facts } = JSON.parse(user) as { facts: Fact[] };
      const use = (id: string) => ({ text: textOf(facts, id), factIds: [id] });
      return { summary: use('innings-1'), highlights: [use('best-bowler'), use('biggest-over'), use('extras-1')] };
    });

  it('writes, saves and sends one summary, even with two servers and after a restart', async () => {
    const { llm, asked } = goodAi();
    const servers = [new Summariser(db, redis, llm, matchId), new Summariser(db, redis, llm, matchId)];
    await Promise.all(servers.map((server) => server.run(1)));
    for (const server of servers) await server.run(1);
    const calls = asked.length;
    await new Summariser(db, redis, llm, matchId).run(1);
    expect(asked).toHaveLength(calls);

    const summaries = await get();
    expect(summaries).toEqual([{ innings: 1, battingTeam: 'Mumbai Indians', score: expect.objectContaining({ runs: 0, wickets: 10 }), summary: expect.stringContaining('0/10'), highlights: expect.any(Array), source: 'ai' }]);
    await expect.poll(() => events).toEqual([{ type: 'summary', matchId, ...summaries[0] }]);
  });

  it('writes it without AI when AI is down, the budget is used, or nobody is watching', async () => {
    const { llm, asked } = goodAi();
    await new Summariser(db, redis, noAi, matchId).run(1);
    expect((await get())[0]).toMatchObject({ source: 'template', highlights: [expect.any(Object), expect.any(Object), expect.any(Object)] });

    await pool.query('TRUNCATE innings_summaries');
    await new Summariser(db, redis, llm, matchId, 0).run(1);
    expect((await get())[0]!.source).toBe('template');

    await pool.query('TRUNCATE innings_summaries');
    await reportFans(redis, matchId, 'test', 0);
    await new Summariser(db, redis, llm, matchId).run(1);
    expect((await get())[0]!.source).toBe('template');
    expect(asked).toEqual([]);
  });

  it('does nothing in the first innings, and knows no other match', async () => {
    await new Summariser(db, redis, noAi, matchId).run(0);
    expect(await get()).toEqual([]);
    await get('nope', 404);
  });

  it('gives the latest two, newest first', async () => {
    for (let i = 0; i < 25; i++) await bowlNext(db, matchId, () => 0.93);
    const summariser = new Summariser(db, redis, noAi, matchId);
    for (const innings of [1, 2, 3]) await summariser.run(innings);
    expect((await get()).map((summary) => summary.innings)).toEqual([3, 2]);
  });

  it('never slows the match down while the AI thinks', async () => {
    const slow: Llm = { generateJson: () => new Promise((resolve) => setTimeout(() => resolve(null), 700)) };
    const simulator = new Simulator(db, redis, matchId, 50, undefined, new Summariser(db, redis, slow, matchId));
    await simulator.start();
    await expect.poll(() => events.filter((event) => event.type === 'ball').length, { timeout: 3000 }).toBeGreaterThan(10);
    // Ten balls at 50 ms went out before the first AI call could even end.
    expect(events.some((event) => event.type === 'summary')).toBe(false);
    await expect.poll(() => events.some((event) => event.type === 'summary'), { timeout: 4000 }).toBe(true);
    await simulator.stop();
  });
});
