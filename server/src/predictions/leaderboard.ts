import type { LeaderboardRow } from '@krikbuzz/shared';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { predictions, users } from '../db/schema.js';

const SIZE = 50;

/** Top fans by total points. Added up from the predictions, so it can never disagree with them. */
export async function getLeaderboard(db: Db, matchId: string): Promise<LeaderboardRow[]> {
  const points = sql<number>`coalesce(sum(${predictions.points}), 0)::int`;
  const exact = sql<number>`(count(*) filter (where ${predictions.points} = 10))::int`;
  const rows = await db
    .select({ userId: users.id, name: users.name, avatar: users.avatar, points, exact })
    .from(predictions)
    .innerJoin(users, eq(users.id, predictions.userId))
    .where(eq(predictions.matchId, matchId))
    .groupBy(users.id)
    // Ties: more exact guesses first, then whoever joined earlier.
    .orderBy(desc(points), desc(exact), asc(users.id))
    .limit(SIZE);
  return rows.map((row, i) => ({ rank: i + 1, ...row }));
}
