import { setTimeout as sleep } from 'node:timers/promises';
import type { Redis } from 'ioredis';
import type { Commentator } from '../ai/commentator.js';
import type { Db } from '../db/client.js';
import { logger } from '../lib/logger.js';
import { ensureMatch } from './bowlNext.js';
import { LeaderLock } from './leaderLock.js';
import { playBall } from './playBall.js';

/** The brief asks for a ball at least every 3 s; this leaves room for a slow moment. */
export const BALL_INTERVAL_MS = 2500;
/** How often an instance that isn't bowling checks whether it should take over. */
const STANDBY_CHECK_MS = 500;

/** Bowls a ball every 2.5 s, forever, on whichever instance holds the lock. */
export class Simulator {
  private readonly lock: LeaderLock;
  private readonly stopSignal = new AbortController();
  private loop: Promise<void> | undefined;

  constructor(
    private readonly db: Db,
    private readonly redis: Redis,
    private readonly matchId: string,
    private readonly intervalMs = BALL_INTERVAL_MS,
    private readonly commentator?: Commentator,
  ) {
    this.lock = new LeaderLock(redis, `sim-leader:${matchId}`);
  }

  async start() {
    await ensureMatch(this.db, this.matchId);
    this.loop = this.run();
  }

  /** Lets the current ball finish, then frees the lock so another instance takes over at once. */
  async stop() {
    this.stopSignal.abort();
    await this.loop;
    await this.lock.release().catch((err: unknown) => logger.warn({ err }, 'could not release simulator lock'));
  }

  private async run() {
    let nextBallAt = Date.now();
    while (!this.stopSignal.signal.aborted) {
      let wait = STANDBY_CHECK_MS;
      try {
        if (await this.lock.hold()) {
          await playBall(this.db, this.redis, this.matchId, this.commentator);
          // Not awaited: the AI prepares later lines while the match goes on. It never throws.
          void this.commentator?.prepare();
          // Count from the planned time, not from now, so small delays don't add up.
          // After a long pause, start again from now rather than rushing out many balls.
          nextBallAt = Math.max(nextBallAt + this.intervalMs, Date.now());
          wait = nextBallAt - Date.now();
        } else {
          nextBallAt = Date.now();
        }
      } catch (err) {
        // Postgres or Redis had a problem. The transaction saved nothing, so trying again is safe.
        logger.error({ err }, 'could not bowl a ball, retrying');
      }
      // stop() cancels the wait, which makes sleep() reject; the loop condition then ends the loop.
      await sleep(wait, undefined, { signal: this.stopSignal.signal }).catch(() => {});
    }
  }
}
