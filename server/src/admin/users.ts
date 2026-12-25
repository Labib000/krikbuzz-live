import type { AdminUser, AdminUserDetail, AdminUserPage, UserChanges, UserFilter } from '@krikbuzz/shared';
import { and, desc, eq, ilike, isNotNull, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { chatMessages, predictions, users } from '../db/schema.js';
import { HttpError } from '../middleware/errors.js';

export const PAGE_SIZE = 20;
const LATEST_MESSAGES = 5;

/** What an admin may see. Listed one by one, so the password hash can never slip out. */
const adminFields = (db: Db) => ({
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  avatar: users.avatar,
  createdAt: users.createdAt,
  chatBannedAt: users.chatBannedAt,
  predictions: db.$count(predictions, eq(predictions.userId, users.id)),
});

type Row = Omit<AdminUser, 'joinedAt' | 'chatBannedAt'> & { createdAt: Date; chatBannedAt: Date | null };

const toAdminUser = ({ createdAt, chatBannedAt, ...row }: Row): AdminUser => ({
  ...row,
  joinedAt: createdAt.toISOString(),
  chatBannedAt: chatBannedAt?.toISOString() ?? null,
});

/** In a LIKE search % and _ mean "anything". A search for "50%" should find exactly that. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** One page of users, newest first. `search` looks in the name and the email. */
export async function listUsers(
  db: Db,
  { search, filter, page }: { search: string; filter: UserFilter; page: number },
): Promise<AdminUserPage> {
  const pattern = `%${escapeLike(search)}%`;
  const where = and(
    search ? or(ilike(users.name, pattern), ilike(users.email, pattern)) : undefined,
    filter === 'fans' ? eq(users.role, 'fan') : undefined,
    filter === 'banned' ? isNotNull(users.chatBannedAt) : undefined,
  );
  const [rows, total] = await Promise.all([
    db
      .select(adminFields(db))
      .from(users)
      .where(where)
      .orderBy(desc(users.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.$count(users, where),
  ]);
  return { users: rows.map(toAdminUser), total, page, pageSize: PAGE_SIZE };
}

/** How many predictions got exactly this many points. */
const withPoints = (points: number) => sql<number>`(count(*) filter (where ${predictions.points} = ${points}))::int`;

/** One user with their results and latest messages, or a 404. */
export async function getUser(db: Db, id: number): Promise<AdminUserDetail> {
  const [[row], [score], messages, latest] = await Promise.all([
    db.select(adminFields(db)).from(users).where(eq(users.id, id)),
    db
      .select({
        points: sql<number>`coalesce(sum(${predictions.points}), 0)::int`,
        exact: withPoints(10),
        close: withPoints(3),
        missed: withPoints(0),
      })
      .from(predictions)
      .where(eq(predictions.userId, id)),
    db.$count(chatMessages, eq(chatMessages.userId, id)),
    db
      .select({ id: chatMessages.id, text: chatMessages.text, createdAt: chatMessages.createdAt })
      .from(chatMessages)
      .where(eq(chatMessages.userId, id))
      .orderBy(desc(chatMessages.id))
      .limit(LATEST_MESSAGES),
  ]);
  if (!row) throw new HttpError(404, 'User not found');
  return {
    ...toAdminUser(row),
    points: score!.points,
    exact: score!.exact,
    close: score!.close,
    missed: score!.missed,
    messages,
    latestMessages: latest.map(({ createdAt, ...message }) => ({ ...message, ts: createdAt.toISOString() })),
  };
}

/** Changes a fan. The admin account comes from the server settings, so it can't be changed here. */
export async function changeUser(db: Db, id: number, { name, avatar, chatBanned }: UserChanges): Promise<AdminUserDetail> {
  // Drizzle skips fields that are undefined. Banning someone twice keeps the first date.
  const banned = { true: sql`coalesce(${users.chatBannedAt}, now())`, false: null };
  const changed = await db
    .update(users)
    .set({ name, avatar, chatBannedAt: chatBanned === undefined ? undefined : banned[`${chatBanned}`] })
    .where(and(eq(users.id, id), eq(users.role, 'fan')))
    .returning({ id: users.id });
  const user = await getUser(db, id); // A 404 if there is no such user.
  if (changed.length === 0) throw new HttpError(403, 'The admin account can’t be changed here');
  return user;
}

/** Read from the database for every message, so a ban counts at once, without a new login. */
export async function isChatBanned(db: Db, userId: number): Promise<boolean> {
  const [user] = await db.select({ chatBannedAt: users.chatBannedAt }).from(users).where(eq(users.id, userId));
  return user?.chatBannedAt != null;
}
