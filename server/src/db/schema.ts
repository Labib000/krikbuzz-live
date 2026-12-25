import type { Avatar, Bucket, ExtraType, Role, Wicket } from '@krikbuzz/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import type { MatchState } from '../sim/engine.js';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').$type<Role>().notNull().default('fan'),
    /** Null if none was chosen. The signup route checks it, so a new picture needs no migration. */
    avatar: text('avatar').$type<Avatar>(),
    /** Since when this person can't post in the chat. Null: they can. */
    chatBannedAt: timestamp('chat_banned_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check('users_role_valid', sql`${t.role} in ('fan', 'admin')`),
    // The unique key is case-sensitive, so A@x.com and a@x.com would count as two accounts.
    check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
  ],
);

export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  teamA: text('team_a').notNull(),
  teamB: text('team_b').notNull(),
  status: text('status').$type<'live'>().notNull().default('live'),
  // Highest seq stored in `balls`. Updated in the same transaction as the ball.
  lastSeq: integer('last_seq').notNull().default(0),
  // Everything the simulator needs to bowl the next ball, so a restart carries on where it stopped.
  state: jsonb('state').$type<MatchState>(),
  // Secret: decides every future ball (see sim/ballRng.ts). It must never be sent to anyone.
  seed: text('seed').notNull().default(sql`gen_random_uuid()::text`),
  createdAt: createdAt(),
});

export const balls = pgTable(
  'balls',
  {
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    seq: integer('seq').notNull(),
    // Innings keeps climbing across matches: 1 and 2 are the first match, 3 and 4 the second.
    innings: integer('innings').notNull(),
    // 1-based: the first over is 1.
    over: integer('over').notNull(),
    // Legal balls bowled in this over so far, including this one if it is legal.
    legalBall: integer('legal_ball').notNull(),
    batter: text('batter').notNull(),
    nonStriker: text('non_striker').notNull(),
    bowler: text('bowler').notNull(),
    // Total for the delivery: batRuns + extras.
    runs: integer('runs').notNull(),
    batRuns: integer('bat_runs').notNull(),
    extras: integer('extras').notNull(),
    extraType: text('extra_type').$type<ExtraType>(),
    isLegal: boolean('is_legal').notNull(),
    wicket: jsonb('wicket').$type<Wicket>(),
    endsOver: boolean('ends_over').notNull().default(false),
    // The innings score after this ball. Overs and run rate are worked out from these.
    scoreRuns: integer('score_runs').notNull(),
    scoreWickets: integer('score_wickets').notNull(),
    scoreLegalBalls: integer('score_legal_balls').notNull(),
    // Runs needed to win; null in the first innings of a match.
    target: integer('target'),
    commentary: text('commentary').notNull(),
    commentarySource: text('commentary_source').$type<'ai' | 'template'>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    // One ball per seq. It is also the index that makes "every ball after seq" fast.
    primaryKey({ columns: [t.matchId, t.seq] }),
    // For the scorecard and Ask: all balls of one innings.
    index('balls_innings_idx').on(t.matchId, t.innings),
    check('balls_runs_add_up', sql`${t.runs} = ${t.batRuns} + ${t.extras}`),
  ],
);

export const predictions = pgTable(
  'predictions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    innings: integer('innings').notNull(),
    over: integer('over').notNull(),
    bucket: text('bucket').$type<Bucket>().notNull(),
    // void: the innings ended before this over was bowled.
    status: text('status').$type<'pending' | 'scored' | 'void'>().notNull().default('pending'),
    points: integer('points'),
    createdAt: createdAt(),
  },
  (t) => [
    // The database itself enforces one prediction per fan per over, even for simultaneous requests.
    unique('predictions_one_per_over').on(t.userId, t.matchId, t.innings, t.over),
    // For scoring: every prediction for one over.
    index('predictions_over_idx').on(t.matchId, t.innings, t.over),
    check('predictions_bucket_valid', sql`${t.bucket} in ('0-5', '6-10', '11+')`),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    text: text('text').notNull(),
    createdAt: createdAt(),
  },
  // For the latest messages of a match.
  (t) => [index('chat_messages_match_idx').on(t.matchId, t.id)],
);

export const inningsSummaries = pgTable(
  'innings_summaries',
  {
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    innings: integer('innings').notNull(),
    summary: text('summary').notNull(),
    highlights: jsonb('highlights').$type<string[]>().notNull(),
    source: text('source').$type<'ai' | 'template'>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.innings] })],
);
