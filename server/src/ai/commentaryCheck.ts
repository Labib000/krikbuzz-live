import { BALLS_PER_OVER, formatOvers } from '@krikbuzz/shared';
import { isAbusive } from '../chat/wordList.js';
import { type Delivery, OVERS_PER_INNINGS } from '../sim/engine.js';
import { shortName, teamsFor } from '../sim/teams.js';
import { isGrounded, numbersIn } from './check.js';

const MAX_LENGTH = 140;

/** Runs still needed to win, or null in a first innings. */
const neededAfter = (d: Delivery) => (d.target === null ? null : Math.max(0, d.target - d.scoreRuns));

/** One ball in words. This is all the AI gets to know about it, and what its line is checked against. */
export function ballFacts(d: Delivery): string {
  const team = teamsFor(d.innings).batting.name;
  let result = `${d.runs} ${d.runs === 1 ? 'run' : 'runs'}`;
  if (d.runs === 0) result = 'dot ball, 0 runs';
  if (d.batRuns === 4) result = 'FOUR, 4 runs';
  if (d.batRuns === 6) result = 'SIX, 6 runs';
  if (d.extraType) result = `${d.extraType}, ${d.runs} ${d.runs === 1 ? 'run' : 'runs'} in total${d.batRuns ? `, ${d.batRuns} of them off the bat` : ''}`;
  if (d.wicket) result = `OUT, ${shortName(d.wicket.player)} is ${d.wicket.kind}, 0 runs`;
  const parts = [`${shortName(d.bowler)} to ${shortName(d.batter)}: ${result}.`, `${team} are now ${d.scoreRuns}/${d.scoreWickets} after ${formatOvers(d.scoreLegalBalls)} overs.`];
  const needed = neededAfter(d);
  if (needed === 0) parts.push(`${team} win the match.`);
  else if (needed !== null) parts.push(`${team} need ${needed} from ${OVERS_PER_INNINGS * BALLS_PER_OVER - d.scoreLegalBalls} balls.`);
  return parts.join(' ');
}

/** What our data never says, so any text that mentions it is made up. */
export const INVENTED =
  /\b(covers?|mid-?wicket|mid-?o(n|ff)|point|slips?|gully|long-?o(n|ff)|third man|leg side|off side|on side|deep|pull(s|ed)?|driv(e|es|en)|drove|cuts?|sweeps?|swept|hook(s|ed)?|flick(s|ed)?|edge[sd]?|nick(s|ed)?|yorker|bouncer|googly|full toss|length|swing(s|ing)?|spin(s|ning)?|crowd|the stands|roars?|stadium|pitch|weather|fielders?|keeper|stumps|career|ipl|world)\b/i;

/** May this line go out with this ball? Everything it says must have happened on exactly this ball. */
export function isTrueLine(line: string, d: Delivery): boolean {
  if (!line.trim() || line.length > MAX_LENGTH || isAbusive(line) || INVENTED.test(line)) return false;
  if (!isGrounded(line, ballFacts(d))) return false;

  /** Something that must be said if it happened, and must not be said if it didn't. */
  const matches = (pattern: RegExp, happened: boolean) => pattern.test(line) === happened;
  const isFour = d.batRuns === 4;
  const isSix = d.batRuns === 6;
  const four = /\bfours?\b|\bboundary\b/i;
  const six = /\bsix(es)?\b|\bmaximum\b/i;
  if (d.extraType) {
    // Hit off a no-ball: the line has to say "no-ball", so FOUR or SIX is optional.
    if ((four.test(line) && !isFour) || (six.test(line) && !isSix)) return false;
  } else if (!matches(four, isFour) || !matches(six, isSix)) return false;
  if (!matches(/\bwides?\b/i, d.extraType === 'wide')) return false;
  if (!matches(/\bno[- ]ball\b/i, d.extraType === 'no-ball')) return false;
  // "Misses out" is not a wicket.
  if (!matches(/(?<!\bmiss(es|ed)? )\bout\b|\bwickets?\b|\bcaught\b|\blbw\b|\bdismiss\w*|\bdeparts?\b|\bgone\b/i, d.wicket !== null)) {
    // "Bumrah has bowled Green" says it without any of those words.
    if (!(d.wicket?.kind === 'bowled' && /\bbowled\b/i.test(line))) return false;
  }
  // The right kind of wicket.
  if (/\bcaught\b/i.test(line) && d.wicket?.kind !== 'caught') return false;
  if (/\blbw\b/i.test(line) && d.wicket?.kind !== 'lbw') return false;
  if (/\brun out\b/i.test(line) && d.wicket?.kind !== 'run out') return false;
  if (d.wicket && d.wicket.kind !== 'bowled' && /\bbowled\b/i.test(line)) return false;

  if (/\bdot\b|\bno runs?\b|\bscoreless\b/i.test(line) && d.runs !== 0) return false;
  if (/\bsingle\b/i.test(line) && d.runs !== 1) return false;
  if (/\b(couple|brace)\b/i.test(line) && d.runs !== 2) return false;
  if (/\b(wins?|won|victory)\b/i.test(line) && neededAfter(d) !== 0) return false;
  // "3 runs" must be the runs of this ball. The 3 could otherwise come from the score, such as 82/3.
  for (const [phrase] of line.matchAll(/\b([\w-]+) (more )?runs?\b/gi)) {
    for (const n of numbersIn(phrase)) if (![d.runs, d.batRuns, neededAfter(d)].includes(n)) return false;
  }
  return true;
}
