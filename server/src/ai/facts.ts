import { type BallMessage, BALLS_PER_OVER, type BattingRow, buildInningsCard, firstInningsOfMatch, type InningsCard } from '@krikbuzz/shared';
import { type MatchState, OVERS_PER_INNINGS, toScore } from '../sim/engine.js';
import { teamsFor } from '../sim/teams.js';

/** One true sentence about the match, worked out from the stored balls. */
export interface Fact {
  /** For example "bat-rohit-sharma" or "over-3-12" (innings 3, over 12). */
  id: string;
  text: string;
}

/**
 * Everything "Ask the match" may talk about. A pure function: the same balls always give the same facts.
 * `balls` are those of the current match and the one before it, in seq order.
 */
export function buildFacts(state: MatchState, balls: BallMessage[]): Fact[] {
  const first = firstInningsOfMatch(state.innings);
  const inningsBalls = (innings: number) => balls.filter((ball) => ball.innings === innings);
  const current = [first, first + 1].map(inningsBalls).filter((list) => list.length > 0);
  return [
    ...nowFacts(state, inningsBalls(state.innings)),
    ...current.flatMap(inningsFacts),
    ...bestFacts(current, 'this match'),
    ...previousMatchFacts(inningsBalls(first - 2), inningsBalls(first - 1)),
  ];
}

/** What a summary of one finished innings may talk about. `before` is the 1st innings, if this was the 2nd. */
export function summaryFacts(balls: BallMessage[], before: BallMessage[]): Fact[] {
  const { innings } = balls[0]!;
  const facts = inningsFacts(balls).filter((fact) => !fact.id.startsWith('over-') && !fact.id.startsWith('yet-to-bat-'));
  const big = biggestOver(balls);
  facts.push(...bestFacts([balls], 'this innings'));
  facts.push({ id: 'biggest-over', text: `Most expensive over of this innings: over ${big.over}, bowled by ${big.bowler}, went for ${count(big.runs, 'run')}.` });
  if (innings % 2 === 0 && before.length > 0) facts.push({ id: 'result', text: `Result of the match: ${matchResult(before.at(-1)!, balls.at(-1)!)}.` });
  return facts;
}

/** The over with the most runs; the earlier one if two are equal. */
export function biggestOver(balls: BallMessage[]) {
  const overs = new Map<number, { over: number; bowler: string; runs: number }>();
  for (const { over, bowler, runs } of balls) {
    const row = overs.get(over) ?? { over, bowler, runs: 0 };
    row.runs += runs;
    overs.set(over, row);
  }
  return [...overs.values()].reduce((best, row) => (row.runs > best.runs ? row : best));
}

/** The score and what is happening at this moment. */
function nowFacts(state: MatchState, balls: BallMessage[]): Fact[] {
  const { batting, bowling } = teamsFor(state.innings);
  const score = toScore(state);
  const which = inningsName(state.innings);
  const facts: Fact[] = [
    { id: 'match', text: `This is match ${Math.ceil(state.innings / 2)} of the simulator: ${teamsFor(1).batting.name} against ${teamsFor(1).bowling.name}, ${OVERS_PER_INNINGS} overs a side. The results are simulated, not real.` },
  ];
  const last = balls.at(-1);
  if (last) {
    facts.push(
      { id: 'score', text: `${batting.name} are ${score.runs}/${score.wickets} after ${score.overs} overs in the ${which}.` },
      { id: 'run-rate', text: `The current run rate of ${batting.name} is ${score.runRate} runs per over.` },
      { id: 'crease', text: `Batting now: ${batting.players[state.striker]} and ${batting.players[state.nonStriker]}. ${last.bowler} bowled the latest ball.` },
      { id: 'last-ball', text: `The latest ball, in over ${last.over}: ${last.bowler} to ${last.batter}, ${describe(last)}.` },
      { id: 'partnership', text: partnership(balls) },
      ...lastOver(balls),
    );
  } else {
    facts.push({ id: 'score', text: `The ${which} is about to start. ${batting.name} will bat and ${bowling.name} will bowl.` });
  }
  if (state.target === null) {
    facts.push({ id: 'target', text: `There is no target yet, because this is the ${which}.` });
  } else {
    const needed = state.target - state.runs;
    const ballsLeft = OVERS_PER_INNINGS * BALLS_PER_OVER - state.legalBalls;
    const required = Math.round((needed / ballsLeft) * BALLS_PER_OVER * 100) / 100;
    facts.push({
      id: 'target',
      text: `${batting.name} need ${count(needed, 'run')} from ${count(ballsLeft, 'ball')} to win. The target is ${state.target} and the required run rate is ${required}.`,
    });
  }
  return facts;
}

/** Runs and balls since the last wicket. Extras count, as they do in cricket. */
function partnership(balls: BallMessage[]) {
  const lastWicket = balls.findLastIndex((ball) => ball.wicket);
  const since = balls.slice(lastWicket + 1);
  const runs = since.reduce((sum, ball) => sum + ball.runs, 0);
  return `The current partnership is worth ${count(runs, 'run')} from ${count(since.filter((ball) => ball.isLegal).length, 'legal ball')}.`;
}

/** The last over that is finished. Nothing during the first over of an innings. */
function lastOver(balls: BallMessage[]): Fact[] {
  const end = balls.findLast((ball) => ball.endsOver);
  if (!end) return [];
  const list = balls.filter((ball) => ball.over === end.over);
  return [{ id: 'last-over', text: `The last finished over was over ${end.over}, bowled by ${end.bowler}: ${overTotals(list)}.` }];
}

function overTotals(balls: BallMessage[]) {
  const runs = balls.reduce((total, ball) => total + ball.runs, 0);
  return `${count(runs, 'run')} and ${count(balls.filter((ball) => ball.wicket).length, 'wicket')}`;
}

/** Batters, bowlers, wickets, overs and totals of one innings. */
function inningsFacts(balls: BallMessage[]): Fact[] {
  const { innings } = balls[0]!;
  const { batting, bowling } = teamsFor(innings);
  const card = buildInningsCard(balls, batting.name)!;
  const which = inningsName(innings);
  const facts: Fact[] = [];

  facts.push({ id: `innings-${innings}`, text: `In the ${which}, ${batting.name} ${isOver(card) ? 'finished on' : 'have reached'} ${card.score.runs}/${card.score.wickets} in ${card.score.overs} overs.` });
  for (const row of card.batting) facts.push({ id: `bat-${slug(row.player)}`, text: battingText(row, batting.name) });
  const waiting = batting.players.filter((player) => !card.batting.some((row) => row.player === player));
  if (waiting.length > 0) {
    facts.push({ id: `yet-to-bat-${innings}`, text: `${isOver(card) ? 'Did not bat' : 'Yet to bat'} for ${batting.name}: ${waiting.join(', ')}.` });
  }
  for (const row of card.bowling) {
    facts.push({
      id: `bowl-${slug(row.player)}`,
      text: `${row.player} (${bowling.name}) has bowled ${row.overs} overs, given away ${count(row.runs, 'run')} and taken ${count(row.wickets, 'wicket')}.`,
    });
  }

  const sum = (pick: (row: BattingRow) => number) => card.batting.reduce((total, row) => total + pick(row), 0);
  facts.push({ id: `boundaries-${innings}`, text: `${batting.name} have hit ${count(sum((row) => row.fours), 'four')} and ${count(sum((row) => row.sixes), 'six')} in the ${which}.` });
  const wides = balls.filter((ball) => ball.extraType === 'wide').length;
  const noBalls = balls.filter((ball) => ball.extraType === 'no-ball').length;
  facts.push({ id: `extras-${innings}`, text: `${bowling.name} have given away ${count(card.extras, 'extra')} in the ${which}: ${count(wides, 'wide')} and ${count(noBalls, 'no-ball')}.` });

  const wickets = balls.filter((ball) => ball.wicket);
  if (wickets.length === 0) facts.push({ id: `wickets-${innings}`, text: `${batting.name} have not lost a wicket in the ${which}.` });
  for (const ball of wickets) {
    const { player, kind } = ball.wicket!;
    const how = kind === 'run out' ? 'run out' : `${kind}, bowler ${ball.bowler}`;
    facts.push({
      id: `wicket-${innings}-${ball.score.wickets}`,
      text: `Wicket ${ball.score.wickets} of ${batting.name}: ${player}, ${how}, in over ${ball.over}, with the score at ${ball.score.runs}/${ball.score.wickets}.`,
    });
  }

  for (let over = 1; over <= balls.at(-1)!.over; over++) {
    const list = balls.filter((ball) => ball.over === over);
    const soFar = list.at(-1)!.endsOver ? '' : ' so far';
    facts.push({
      id: `over-${innings}-${over}`,
      text: `Over ${over} of the ${which}, bowled by ${list[0]!.bowler}: ${overTotals(list)}${soFar}.`,
    });
  }
  return facts;
}

/** The best performances of the match so far. Ties name everyone. */
function bestFacts(innings: BallMessage[][], label: 'this match' | 'this innings'): Fact[] {
  const cards = innings.map((balls) => buildInningsCard(balls, teamsFor(balls[0]!.innings).batting.name)!);
  const batters = cards.flatMap((card) => card.batting);
  const bowlers = cards.flatMap((card) => card.bowling);
  if (batters.length === 0) return [];
  const facts: Fact[] = [];

  const mostRuns = Math.max(...batters.map((row) => row.runs));
  const top = batters.filter((row) => row.runs === mostRuns);
  facts.push({
    id: 'top-scorer',
    text: mostRuns === 0
      ? `Nobody has scored a run in ${label} yet.`
      : `Top scorer of ${label}: ${top.map((row) => `${row.player} with ${count(row.runs, 'run')} from ${count(row.balls, 'ball')}`).join(', and ')}.`,
  });

  const mostSixes = Math.max(...batters.map((row) => row.sixes));
  facts.push({
    id: 'most-sixes',
    text: mostSixes === 0
      ? `Nobody has hit a six in ${label} yet.`
      : `Most sixes in ${label}: ${batters.filter((row) => row.sixes === mostSixes).map((row) => row.player).join(' and ')} with ${mostSixes}.`,
  });

  const mostWickets = Math.max(...bowlers.map((row) => row.wickets));
  const withMost = bowlers.filter((row) => row.wickets === mostWickets);
  // Equal wickets: the bowler who gave away fewer runs is better.
  const fewestRuns = Math.min(...withMost.map((row) => row.runs));
  facts.push({
    id: 'best-bowler',
    text: mostWickets === 0
      ? `No bowler has taken a wicket in ${label} yet.`
      : `Best bowler of ${label}: ${withMost.filter((row) => row.runs === fewestRuns).map((row) => `${row.player} with ${count(row.wickets, 'wicket')} for ${count(row.runs, 'run')}`).join(', and ')}.`,
  });
  return facts;
}

/** For example "Mumbai Indians won by 12 runs". Takes the last ball of each innings. */
export function matchResult(one: BallMessage, two: BallMessage) {
  const lead = two.score.runs - one.score.runs;
  if (lead > 0) return `${teamsFor(two.innings).batting.name} won by ${count(10 - two.score.wickets, 'wicket')}`;
  if (lead < 0) return `${teamsFor(one.innings).batting.name} won by ${count(-lead, 'run')}`;
  return 'The match was a tie';
}

/** Who won the match before this one. Nothing if we don't have both innings. */
function previousMatchFacts(first: BallMessage[], second: BallMessage[]): Fact[] {
  const [one, two] = [first.at(-1), second.at(-1)];
  if (!one || !two) return [];
  const [teamOne, teamTwo] = [teamsFor(one.innings).batting.name, teamsFor(two.innings).batting.name];
  return [
    {
      id: 'previous-match',
      text: `In the previous match, ${teamOne} made ${one.score.runs}/${one.score.wickets} and ${teamTwo} made ${two.score.runs}/${two.score.wickets}. ${matchResult(one, two)}.`,
    },
  ];
}

function battingText(row: BattingRow, team: string) {
  const strikeRate = row.balls === 0 ? '' : `, strike rate ${Math.round((row.runs / row.balls) * 1000) / 10}`;
  const status = row.out ? `out (${row.out})` : 'not out';
  return `${row.player} (${team}) has ${count(row.runs, 'run')} from ${count(row.balls, 'ball')}, with ${count(row.fours, 'four')} and ${count(row.sixes, 'six')}${strikeRate}, ${status}.`;
}

function describe(ball: BallMessage) {
  if (ball.wicket) return `wicket: ${ball.wicket.player} is out (${ball.wicket.kind})`;
  if (ball.extraType) return `${ball.extraType}, ${count(ball.runs, 'run')} in total`;
  return count(ball.runs, 'run');
}

function isOver({ score }: InningsCard) {
  return score.wickets === 10 || score.legalBalls === OVERS_PER_INNINGS * BALLS_PER_OVER || (score.target !== null && score.runs >= score.target);
}

const inningsName = (innings: number) => (innings % 2 === 1 ? '1st innings' : '2nd innings');
export const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');
export const count = (n: number, word: string) => `${n} ${n === 1 ? word : word === 'six' ? 'sixes' : `${word}s`}`;
