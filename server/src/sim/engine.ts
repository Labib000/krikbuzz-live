import { BALLS_PER_OVER, type ExtraType, formatOvers, type Score, type Wicket } from '@krikbuzz/shared';
import { teamsFor } from './teams.js';

// The rules of the match as pure functions: no database, no clock, no hidden state.
// The same state and the same random numbers always give the same ball, so it is easy to test.

export const OVERS_PER_INNINGS = 20;
const LEGAL_BALLS_PER_INNINGS = OVERS_PER_INNINGS * BALLS_PER_OVER;
const PLAYERS = 11;
const BOWLERS = 5;
/** The last four in the batting order are in the team for their bowling. */
const WEAK_BATTERS = 4;

/** Everything needed to bowl the next ball. Players are positions (0-10) in the batting order. */
export interface MatchState {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  striker: number;
  nonStriker: number;
  /** Who comes in at the next wicket. */
  nextBatter: number;
}

/** One ball, before it gets a seq, commentary and a time. */
export interface Delivery {
  innings: number;
  over: number;
  legalBall: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  batRuns: number;
  extras: number;
  extraType: ExtraType | null;
  isLegal: boolean;
  wicket: Wicket | null;
  /** Last ball of the over, or of an innings that ends mid-over. */
  endsOver: boolean;
  scoreRuns: number;
  scoreWickets: number;
  scoreLegalBalls: number;
  target: number | null;
}

/** Returns a number from 0 up to (not including) 1, like Math.random. */
export type Rng = () => number;

export function newInnings(innings: number, target: number | null): MatchState {
  return { innings, runs: 0, wickets: 0, legalBalls: 0, target, striker: 0, nonStriker: 1, nextBatter: 2 };
}

type Outcome = 'wide' | 'no-ball' | 'wicket' | 0 | 1 | 2 | 3 | 4 | 6;

// Rough T20 odds. Each number is a weight, not a percentage.
const OUTCOMES: [Outcome, number][] = [
  [0, 33],
  [1, 34],
  [2, 8],
  [3, 1],
  [4, 11],
  [6, 5],
  ['wicket', 5],
  ['wide', 3],
  ['no-ball', 1],
];
// The same for the last four batters: they get out more often and hit fewer boundaries.
const WEAK_BATTER_OUTCOMES: [Outcome, number][] = [
  [0, 42],
  [1, 33],
  [2, 5],
  [3, 1],
  [4, 6],
  [6, 2],
  ['wicket', 12],
  ['wide', 3],
  ['no-ball', 1],
];
const NO_BALL_RUNS: [number, number][] = [
  [0, 5],
  [1, 3],
  [4, 1],
  [6, 1],
];
const WICKET_KINDS: [Wicket['kind'], number][] = [
  ['caught', 6],
  ['bowled', 2],
  ['lbw', 1],
  ['run out', 1],
];

/** Picks one option at random; an option with twice the weight comes up twice as often. */
function pick<T>(options: [T, number][], rng: Rng): T {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  let left = rng() * total;
  for (const [value, weight] of options) {
    left -= weight;
    if (left < 0) return value;
  }
  return options[0]![0]; // Only reachable through rounding.
}

/** Bowls one ball. Never changes `state`: it returns the ball and a new state. */
export function bowl(state: MatchState, rng: Rng): { delivery: Delivery; next: MatchState } {
  const { batting, bowling } = teamsFor(state.innings);
  const overIndex = Math.floor(state.legalBalls / BALLS_PER_OVER);
  const ballsInOver = state.legalBalls % BALLS_PER_OVER;

  const isWeakBatter = state.striker >= PLAYERS - WEAK_BATTERS;
  const outcome = pick(isWeakBatter ? WEAK_BATTER_OUTCOMES : OUTCOMES, rng);
  const isLegal = outcome !== 'wide' && outcome !== 'no-ball';
  const extraType: ExtraType | null = outcome === 'wide' || outcome === 'no-ball' ? outcome : null;
  const extras = extraType ? 1 : 0;
  let batRuns = 0;
  if (typeof outcome === 'number') batRuns = outcome;
  if (outcome === 'no-ball') batRuns = pick(NO_BALL_RUNS, rng);
  const wicket: Wicket | null =
    outcome === 'wicket' ? { kind: pick(WICKET_KINDS, rng), player: batting.players[state.striker]! } : null;

  const after: MatchState = {
    ...state,
    runs: state.runs + batRuns + extras,
    wickets: state.wickets + (wicket ? 1 : 0),
    legalBalls: state.legalBalls + (isLegal ? 1 : 0),
  };

  const inningsOver = isInningsOver(after);
  const delivery: Delivery = {
    innings: state.innings,
    over: overIndex + 1,
    legalBall: ballsInOver + (isLegal ? 1 : 0),
    batter: batting.players[state.striker]!,
    nonStriker: batting.players[state.nonStriker]!,
    // The last five players take turns, so nobody bowls twice in a row or more than 4 overs.
    bowler: bowling.players[PLAYERS - BOWLERS + (overIndex % BOWLERS)]!,
    runs: batRuns + extras,
    batRuns,
    extras,
    extraType,
    isLegal,
    wicket,
    endsOver: inningsOver || (isLegal && after.legalBalls % BALLS_PER_OVER === 0),
    scoreRuns: after.runs,
    scoreWickets: after.wickets,
    scoreLegalBalls: after.legalBalls,
    target: state.target,
  };

  if (inningsOver) return { delivery, next: startNextInnings(after) };

  if (wicket) {
    after.striker = state.nextBatter;
    after.nextBatter = state.nextBatter + 1;
  }
  // Batters swap ends after an odd number of runs, and again at the end of an over.
  if (batRuns % 2 === 1) swapEnds(after);
  if (isLegal && after.legalBalls % BALLS_PER_OVER === 0) swapEnds(after);
  return { delivery, next: after };
}

function swapEnds(state: MatchState) {
  [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
}

function isInningsOver(state: MatchState) {
  const allOut = state.wickets === PLAYERS - 1;
  const oversDone = state.legalBalls === LEGAL_BALLS_PER_INNINGS;
  const chaseWon = state.target !== null && state.runs >= state.target;
  return allOut || oversDone || chaseWon;
}

/** After the first innings the other team chases. After the second, a new match starts. */
function startNextInnings(ended: MatchState): MatchState {
  const target = ended.innings % 2 === 1 ? ended.runs + 1 : null;
  return newInnings(ended.innings + 1, target);
}

export function toScore(s: { runs: number; wickets: number; legalBalls: number; target: number | null }): Score {
  const overs = s.legalBalls / BALLS_PER_OVER;
  return {
    runs: s.runs,
    wickets: s.wickets,
    legalBalls: s.legalBalls,
    overs: formatOvers(s.legalBalls),
    // Before the first legal ball there are no overs to divide by.
    runRate: overs === 0 ? 0 : Math.round((s.runs / overs) * 100) / 100,
    target: s.target,
  };
}
