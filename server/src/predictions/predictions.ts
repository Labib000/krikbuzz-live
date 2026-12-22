import type { Bucket, Prediction, Votes } from '@krikbuzz/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { balls, matches, predictions } from '../db/schema.js';
import { HttpError } from '../middleware/errors.js';

/** The fields a fan may see, in the shape of `Prediction`. */
const publicFields = {
  innings: predictions.innings,
  over: predictions.over,
  bucket: predictions.bucket,
  status: predictions.status,
  points: predictions.points,
};

interface NewPrediction {
  userId: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: Bucket;
}

/** Saves a prediction for an over that has not started yet. */
export async function savePrediction(db: Db, input: NewPrediction): Promise<Prediction> {
  return db.transaction(async (tx) => {
    // FOR SHARE: many fans can predict at once, but a ball can't be recorded until we finish,
    // because bowlNext() locks the same row. So the over can't start between the check and the insert.
    const [match] = await tx.select().from(matches).where(eq(matches.id, input.matchId)).for('share');
    if (!match?.state) throw new HttpError(404, 'Match not found');
    const current = match.state.innings;

    if (input.innings > current + 1) throw new HttpError(400, 'innings: only the current and the next innings are open');
    if (input.innings < current) throw new HttpError(409, 'Predictions for this over are closed');
    if (input.innings === current) {
      // An over has started once any ball of it exists, even a wide.
      const [last] = await tx
        .select({ innings: balls.innings, over: balls.over })
        .from(balls)
        .where(and(eq(balls.matchId, input.matchId), eq(balls.seq, match.lastSeq)));
      const lastStartedOver = last?.innings === current ? last.over : 0;
      if (input.over <= lastStartedOver) throw new HttpError(409, 'Predictions for this over are closed');
    }

    // The unique key decides, so two requests at the same moment can't both be saved.
    const [saved] = await tx.insert(predictions).values(input).onConflictDoNothing().returning(publicFields);
    if (!saved) throw new HttpError(409, 'You already predicted this over');
    return saved;
  });
}

/** A fan's latest predictions, newest first. */
export async function myPredictions(db: Db, matchId: string, userId: number): Promise<Prediction[]> {
  return db
    .select(publicFields)
    .from(predictions)
    .where(and(eq(predictions.userId, userId), eq(predictions.matchId, matchId)))
    .orderBy(desc(predictions.innings), desc(predictions.over))
    .limit(20);
}

/** How all fans voted on one over. Only for fans who have voted on it themselves, so nobody can copy the crowd. */
export async function votesFor(db: Db, matchId: string, userId: number, innings: number, over: number): Promise<Votes> {
  const rows = await db
    .select({
      bucket: predictions.bucket,
      count: sql<number>`count(*)::int`,
      hasMine: sql<boolean>`bool_or(${predictions.userId} = ${userId})`,
    })
    .from(predictions)
    .where(and(eq(predictions.matchId, matchId), eq(predictions.innings, innings), eq(predictions.over, over)))
    .groupBy(predictions.bucket);
  if (!rows.some((row) => row.hasMine)) throw new HttpError(403, 'Predict this over first to see the votes');

  const votes: Votes = { '0-5': 0, '6-10': 0, '11+': 0 };
  for (const { bucket, count } of rows) votes[bucket] = count;
  return votes;
}
