import type { BallMessage, BattingRow, BowlingRow, InningsCard } from './index.js';

// Used by the server and the browser, so both always work out the same scorecard.

export const BALLS_PER_OVER = 6;

/** Legal balls as cricket overs: 22 → "3.4". */
export function formatOvers(legalBalls: number) {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

/** A match is an odd innings and the even one after it. Returns the odd one. */
export function firstInningsOfMatch(innings: number) {
  return innings % 2 === 1 ? innings : innings - 1;
}

/** Adds up the balls of one innings (in seq order) into a scorecard. */
export function buildInningsCard(balls: BallMessage[], battingTeam: string): InningsCard | null {
  const last = balls.at(-1);
  if (!last) return null;

  // A Map keeps insertion order, so batters and bowlers appear in the order they came in.
  const batting = new Map<string, BattingRow>();
  const bowling = new Map<string, { runs: number; wickets: number; legalBalls: number }>();
  const batterRow = (player: string) => {
    let row = batting.get(player);
    if (!row) batting.set(player, (row = { player, runs: 0, balls: 0, fours: 0, sixes: 0, out: null }));
    return row;
  };
  let extras = 0;

  for (const ball of balls) {
    const batter = batterRow(ball.batter);
    batterRow(ball.nonStriker);
    batter.runs += ball.batRuns;
    // A wide can't be hit, so it doesn't count as a ball faced. A no-ball does.
    if (ball.extraType !== 'wide') batter.balls += 1;
    if (ball.batRuns === 4) batter.fours += 1;
    if (ball.batRuns === 6) batter.sixes += 1;
    if (ball.wicket) batterRow(ball.wicket.player).out = ball.wicket.kind;
    extras += ball.extras;

    let bowler = bowling.get(ball.bowler);
    if (!bowler) bowling.set(ball.bowler, (bowler = { runs: 0, wickets: 0, legalBalls: 0 }));
    // Wides and no-balls count against the bowler.
    bowler.runs += ball.runs;
    if (ball.isLegal) bowler.legalBalls += 1;
    // A run out is the fielders' wicket, not the bowler's.
    if (ball.wicket && ball.wicket.kind !== 'run out') bowler.wickets += 1;
  }

  return {
    innings: last.innings,
    battingTeam,
    score: last.score,
    extras,
    batting: [...batting.values()],
    bowling: [...bowling].map(
      ([player, b]): BowlingRow => ({ player, overs: formatOvers(b.legalBalls), runs: b.runs, wickets: b.wickets }),
    ),
  };
}
