import { setTimeout as sleep } from 'node:timers/promises';
import type { BallMessage } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';
import type { Db } from '../db/client.js';
import { logger } from '../lib/logger.js';
import { bowlNext, ensureMatch } from './bowlNext.js';
import { LeaderLock } from './leaderLock.js';

/** The brief asks for a ball at least every 3 s; this leaves room for a slow moment. */
export const BALL_INTERVAL_MS = 2500;
/** How often an instance that isn't bowling checks whether it should take over. */
const STANDBY_CHECK_MS = 500;

/** Redis channel that carries every event of a match to all server instances. */
export const matchChannel = (matchId: string) => `match:${matchId}`;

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
          await this.publish(await bowlNext(this.db, this.matchId));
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

  private async publish(ball: BallMessage) {
    try {
      await this.redis.publish(matchChannel(this.matchId), JSON.stringify(ball));
    } catch (err) {
      // The ball is already stored, so fans can still get it from the database.
      logger.error({ err, seq: ball.seq }, 'could not publish ball');
    }
  }
}
