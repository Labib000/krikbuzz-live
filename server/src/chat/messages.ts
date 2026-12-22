import type { ChatMessage } from '@krikbuzz/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { chatMessages, users } from '../db/schema.js';

const HISTORY_SIZE = 50;

/** The latest messages, oldest first. */
export async function recentMessages(db: Db, matchId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select({
      id: chatMessages.id,
      userId: chatMessages.userId,
      name: users.name,
      text: chatMessages.text,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .innerJoin(users, eq(users.id, chatMessages.userId))
    .where(eq(chatMessages.matchId, matchId))
    .orderBy(desc(chatMessages.id))
    .limit(HISTORY_SIZE);
  return rows
    .reverse()
    .map(({ createdAt, ...row }) => ({ type: 'chat', matchId, ...row, ts: createdAt.toISOString() }));
}

export async function saveMessage(
  db: Db,
  matchId: string,
  user: { id: number; name: string },
  text: string,
): Promise<ChatMessage> {
  const [row] = await db.insert(chatMessages).values({ matchId, userId: user.id, text }).returning();
  return { type: 'chat', matchId, id: row!.id, userId: user.id, name: user.name, text, ts: row!.createdAt.toISOString() };
}

/** Returns false if there was no such message. */
export async function deleteMessage(db: Db, matchId: string, id: number): Promise<boolean> {
  const deleted = await db
    .delete(chatMessages)
    .where(and(eq(chatMessages.matchId, matchId), eq(chatMessages.id, id)))
    .returning({ id: chatMessages.id });
  return deleted.length > 0;
}
