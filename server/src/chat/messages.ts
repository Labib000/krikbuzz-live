import { CHAT_PAGE_SIZE, type ChatMessage, type PublicUser } from '@krikbuzz/shared';
import { and, desc, eq, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { chatMessages, users } from '../db/schema.js';

/** The latest messages, oldest first. With `before`, the ones just before that message. */
export async function recentMessages(db: Db, matchId: string, before?: number): Promise<ChatMessage[]> {
  const rows = await db
    .select({
      id: chatMessages.id,
      userId: chatMessages.userId,
      name: users.name,
      avatar: users.avatar,
      text: chatMessages.text,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .innerJoin(users, eq(users.id, chatMessages.userId))
    .where(and(eq(chatMessages.matchId, matchId), before === undefined ? undefined : lt(chatMessages.id, before)))
    .orderBy(desc(chatMessages.id))
    .limit(CHAT_PAGE_SIZE);
  return rows
    .reverse()
    .map(({ createdAt, ...row }) => ({ type: 'chat', matchId, ...row, ts: createdAt.toISOString() }));
}

export async function saveMessage(
  db: Db,
  matchId: string,
  user: Pick<PublicUser, 'id' | 'name' | 'avatar'>,
  text: string,
): Promise<ChatMessage> {
  const [row] = await db.insert(chatMessages).values({ matchId, userId: user.id, text }).returning();
  return {
    type: 'chat',
    matchId,
    id: row!.id,
    userId: user.id,
    name: user.name,
    avatar: user.avatar,
    text,
    ts: row!.createdAt.toISOString(),
  };
}

/** Returns false if there was no such message. */
export async function deleteMessage(db: Db, matchId: string, id: number): Promise<boolean> {
  const deleted = await db
    .delete(chatMessages)
    .where(and(eq(chatMessages.matchId, matchId), eq(chatMessages.id, id)))
    .returning({ id: chatMessages.id });
  return deleted.length > 0;
}
