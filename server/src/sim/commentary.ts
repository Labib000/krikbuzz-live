import type { Delivery } from './engine.js';
import { shortName } from './teams.js';

/** A plain line built only from the ball itself. Always available, so a ball never waits for AI. */
export function templateLine(d: Delivery): string {
  const start = `${shortName(d.bowler)} to ${shortName(d.batter)}`;
  if (d.wicket) return `${start}, OUT! ${shortName(d.wicket.player)} is ${d.wicket.kind}.`;
  if (d.extraType === 'wide') return `${start}, wide.`;
  if (d.extraType === 'no-ball') return `${start}, no-ball${d.batRuns ? `, and ${runsText(d.batRuns)} off the bat` : ''}.`;
  if (d.batRuns === 0) return `${start}, no run.`;
  if (d.batRuns === 4) return `${start}, FOUR!`;
  if (d.batRuns === 6) return `${start}, SIX!`;
  return `${start}, ${runsText(d.batRuns)}.`;
}

function runsText(runs: number) {
  return runs === 1 ? '1 run' : `${runs} runs`;
}
