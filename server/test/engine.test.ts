import { describe, expect, it } from 'vitest';
import { bowl, type Delivery, type MatchState, newInnings, type Rng, toScore } from '../src/sim/engine.js';
import { templateLine } from '../src/sim/commentary.js';
import { shortName, TEAMS } from '../src/sim/teams.js';

/** Repeatable random numbers (mulberry32), so a failing test fails the same way every time. */
function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The outcome weights add up to 101. These land inside each outcome's range.
const at = (position: number) => () => position / 101;
const DOT = at(10);
const ONE = at(50);
const WICKET = at(94);
const WIDE = at(98);

describe('bowl', () => {
  const start = newInnings(1, null);

  it('does not change the state it is given', () => {
    const copy = { ...start };
    bowl(start, ONE);
    expect(start).toEqual(copy);
  });

  it('a wide adds a run but no legal ball, and the batters stay put', () => {
    const { delivery, next } = bowl(start, WIDE);
    expect(delivery).toMatchObject({ runs: 1, batRuns: 0, extras: 1, extraType: 'wide', isLegal: false, legalBall: 0 });
    expect(next).toMatchObject({ runs: 1, legalBalls: 0, striker: 0 });
  });

  it('a single swaps the batters', () => {
    expect(bowl(start, ONE).next).toMatchObject({ striker: 1, nonStriker: 0 });
  });

  it('the end of an over swaps the batters, and a single off the last ball keeps the strike', () => {
    const lastBall: MatchState = { ...start, legalBalls: 5 };
    expect(bowl(lastBall, DOT).next.striker).toBe(1);
    expect(bowl(lastBall, ONE).next.striker).toBe(0);
  });

  it('a wicket brings in the next batter', () => {
    const { delivery, next } = bowl(start, WICKET);
    expect(delivery.wicket?.player).toBe(delivery.batter);
    expect(next).toMatchObject({ wickets: 1, striker: 2, nextBatter: 3 });
  });

  it('all out ends the innings and sets the target', () => {
    const { delivery, next } = bowl({ ...start, runs: 80, wickets: 9, legalBalls: 50, nextBatter: 11 }, WICKET);
    expect(delivery.scoreWickets).toBe(10);
    expect(next).toEqual(newInnings(2, 81));
  });

  it('20 overs end the innings', () => {
    expect(bowl({ ...start, runs: 150, legalBalls: 119 }, DOT).next).toEqual(newInnings(2, 151));
  });

  it('reaching the target ends the match, even on a wide, and a new match starts', () => {
    expect(bowl({ ...newInnings(2, 100), runs: 99, legalBalls: 60 }, WIDE).next).toEqual(newInnings(3, null));
  });
});

describe('teams', () => {
  const players = [...TEAMS.A.players, ...TEAMS.B.players];

  it('has 11 players in each team, and 22 different names in the commentary', () => {
    expect([TEAMS.A.players.length, TEAMS.B.players.length]).toEqual([11, 11]);
    expect(new Set(players.map(shortName)).size).toBe(22);
  });

  it('uses surnames in the commentary, except for the two Singhs', () => {
    expect(['Quinton de Kock', 'Arshdeep Singh', 'Rinku Singh'].map(shortName)).toEqual(['de Kock', 'Arshdeep', 'Rinku']);
    expect(templateLine(bowl(newInnings(2, 150), ONE).delivery)).toBe('Santner to Allen, 1 run.');
  });
});

describe('toScore', () => {
  it('shows overs and run rate from legal balls only', () => {
    expect(toScore({ runs: 31, wickets: 1, legalBalls: 21, target: null })).toMatchObject({ overs: '3.3', runRate: 8.86 });
    expect(toScore({ runs: 1, wickets: 0, legalBalls: 0, target: null }).runRate).toBe(0);
  });
});

describe('20,000 random balls', () => {
  const deliveries: Delivery[] = [];
  let state = newInnings(1, null);
  const rng = seeded(1);
  for (let i = 0; i < 20_000; i++) {
    const result = bowl(state, rng);
    deliveries.push(result.delivery);
    state = result.next;
  }

  it('the stored score always equals the raw balls added up', () => {
    let [innings, runs, wickets, legal] = [0, 0, 0, 0];
    for (const d of deliveries) {
      if (d.innings !== innings) [innings, runs, wickets, legal] = [d.innings, 0, 0, 0];
      // Over and ball numbers must follow from the legal balls before this one.
      expect(d.over).toBe(Math.floor(legal / 6) + 1);
      runs += d.batRuns + d.extras;
      wickets += d.wicket ? 1 : 0;
      legal += d.isLegal ? 1 : 0;
      expect([d.scoreRuns, d.scoreWickets, d.scoreLegalBalls]).toEqual([runs, wickets, legal]);
      expect(legal).toBeLessThanOrEqual(120);
      expect(wickets).toBeLessThanOrEqual(10);
    }
  });

  it('innings go up one at a time and a batter who is out never returns', () => {
    const out = new Set<string>();
    let innings = 1;
    for (const d of deliveries) {
      if (d.innings !== innings) {
        expect(d.innings).toBe(innings + 1);
        innings = d.innings;
        out.clear();
      }
      expect(d.batter).not.toBe(d.nonStriker);
      expect(out.has(d.batter) || out.has(d.nonStriker)).toBe(false);
      if (d.wicket) out.add(d.wicket.player);
    }
  });

  it('the last four batters score more slowly and get out more often', () => {
    const order = [...TEAMS.A.players.entries(), ...TEAMS.B.players.entries()];
    const position = new Map<string, number>(order.map(([i, name]) => [name, i]));
    const stats = (from: number, to: number) => {
      const faced = deliveries.filter((d) => position.get(d.batter)! >= from && position.get(d.batter)! <= to);
      return {
        runs: faced.reduce((sum, d) => sum + d.batRuns, 0) / faced.length,
        outs: faced.filter((d) => d.wicket).length / faced.length,
      };
    };
    const [top, tail] = [stats(0, 6), stats(7, 10)];
    expect(tail.runs).toBeLessThan(top.runs * 0.8);
    expect(tail.outs).toBeGreaterThan(top.outs * 1.5);
  });

  it('scores look like T20 cricket', () => {
    const firstInnings = deliveries.filter((d, i) => d.innings % 2 === 1 && deliveries[i + 1]?.innings === d.innings + 1);
    const average = firstInnings.reduce((sum, d) => sum + d.scoreRuns, 0) / firstInnings.length;
    expect(average).toBeGreaterThan(120);
    expect(average).toBeLessThan(200);
  });
});
