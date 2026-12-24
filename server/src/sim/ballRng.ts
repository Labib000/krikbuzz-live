import { createHash } from 'node:crypto';
import { bowl, type Delivery, type MatchState, type Rng } from './engine.js';

/**
 * The random numbers of one ball. They depend only on the match's secret seed and the ball's seq,
 * so looking ahead and really bowling give the same ball. Without the seed nobody can work them out.
 */
export function ballRng(seed: string, seq: number): Rng {
  let n = 0;
  // 6 bytes of the hash, as a number from 0 up to (not including) 1.
  return () => createHash('sha256').update(`${seed}:${seq}:${n++}`).digest().readUIntBE(0, 6) / 2 ** 48;
}

export interface UpcomingBall {
  seq: number;
  delivery: Delivery;
}

/** The balls from the next one to the end of the next over. Only for the server: never send these to anyone. */
export function lookAhead(match: { state: MatchState; seed: string; lastSeq: number }): UpcomingBall[] {
  const upcoming: UpcomingBall[] = [];
  let { state, lastSeq: seq } = match;
  let oversLeft = 2; // The rest of this over, and all of the next one.
  while (oversLeft > 0) {
    seq += 1;
    const { delivery, next } = bowl(state, ballRng(match.seed, seq));
    upcoming.push({ seq, delivery });
    state = next;
    if (delivery.endsOver) oversLeft -= 1;
  }
  return upcoming;
}
