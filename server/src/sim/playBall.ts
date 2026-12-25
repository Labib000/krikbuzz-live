import type { BallMessage } from '@krikbuzz/shared';
import type { Redis } from 'ioredis';
import type { Commentator } from '../ai/commentator.js';
import type { Db } from '../db/client.js';
import { logger } from '../lib/logger.js';
import { ballsBowled } from '../lib/metrics.js';
import { getLeaderboard } from '../predictions/leaderboard.js';
import { bowlNext } from './bowlNext.js';
import { publishEvent } from './publish.js';

/** Bowls one ball and tells everyone. After the last ball of an over, sends the new leaderboard too. */
export async function playBall(db: Db, redis: Redis, matchId: string, commentator?: Commentator): Promise<BallMessage> {
  const ball = await bowlNext(db, matchId, undefined, (seq) => commentator?.lineFor(matchId, seq));
  ballsBowled.inc({ commentary: ball.commentarySource });
  await publishEvent(redis, ball);
  if (ball.endsOver) {
    try {
      await publishEvent(redis, { type: 'leaderboard', matchId, leaderboard: await getLeaderboard(db, matchId) });
    } catch (err) {
      // The ball already went out, so a leaderboard problem must not look like a failed ball.
      logger.error({ err }, 'could not send the leaderboard');
    }
  }
  return ball;
}
