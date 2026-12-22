import { eq } from 'drizzle-orm';
import { HttpError } from '../middleware/errors.js';
import type { Db } from './client.js';
import { matches } from './schema.js';

/** Finds a match, or answers 404. */
export async function getMatch(db: Db, id: string) {
  const [match] = await db.select().from(matches).where(eq(matches.id, id));
  if (!match) throw new HttpError(404, 'Match not found');
  return match;
}
