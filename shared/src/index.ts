// Types shared by client and server. More are added as each feature is built.
export * from './scorecard.js';
export * from './stickers.js';

export const WS_PATH = '/ws';

export type Role = 'fan' | 'admin';

/** Runs scored in one over, extras included. */
export const BUCKETS = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof BUCKETS)[number];

export type ExtraType = 'wide' | 'no-ball';

export interface Wicket {
  kind: 'bowled' | 'caught' | 'lbw' | 'run out';
  /** The batter who is out. */
  player: string;
}

/** An innings score at one moment. */
export interface Score {
  runs: number;
  wickets: number;
  legalBalls: number;
  /** Cricket notation: "3.4" is 3 overs and 4 legal balls. */
  overs: string;
  /** Runs per over, to 2 decimals. */
  runRate: number;
  /** Runs needed to win; null in the first innings of a match. */
  target: number | null;
}

/** One delivery. The same shape over REST and WebSocket. */
export interface BallMessage {
  type: 'ball';
  matchId: string;
  /** Goes up by exactly 1 per ball and never resets. */
  seq: number;
  /** Never resets either: 1 and 2 are the first match, 3 and 4 the second. */
  innings: number;
  /** 1-based. */
  over: number;
  /** Legal balls bowled in this over so far, including this one if it is legal. */
  legalBall: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  /** Total for the delivery: batRuns + extras. */
  runs: number;
  batRuns: number;
  extras: number;
  extraType: ExtraType | null;
  isLegal: boolean;
  wicket: Wicket | null;
  /** True on the last ball of an over, or of an innings that ends mid-over. */
  endsOver: boolean;
  /** The innings score after this ball. */
  score: Score;
  commentary: string;
  commentarySource: 'ai' | 'template';
  /** When the ball was bowled (ISO 8601). */
  ts: string;
}

export interface MatchSummary {
  id: string;
  teamA: string;
  teamB: string;
  status: 'live';
  lastSeq: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: Score;
}

export interface BattingRow {
  player: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  /** How the batter got out; null means not out. */
  out: Wicket['kind'] | null;
}

export interface BowlingRow {
  player: string;
  overs: string;
  runs: number;
  wickets: number;
}

export interface InningsCard {
  innings: number;
  battingTeam: string;
  score: Score;
  extras: number;
  batting: BattingRow[];
  bowling: BowlingRow[];
}

/** GET /api/matches/:id. `scorecard` has the innings of the match being played now. */
export interface MatchDetail extends MatchSummary {
  /** The seq of the current match's first ball, or of the next ball if none is bowled yet. */
  firstSeq: number;
  scorecard: InningsCard[];
}

/** Messages in one reply of the chat route. A shorter reply means there are no older ones. */
export const CHAT_PAGE_SIZE = 50;

/** Every error response has this shape. */
export interface ApiError {
  error: string;
}

/** The teams of the demo match. */
export const TEAM_NAMES = ['Mumbai Indians', 'Kolkata Knight Riders'] as const;

/** The pictures a fan can choose at signup. Each one is a file in client/public/images/avatars. */
export const AVATARS = ['bat', 'trophy', 'lion', 'tiger', 'eagle', 'fire', 'lightning', 'crown'] as const;
/** Only the admin account has this one. It isn't in AVATARS, so signup refuses it. */
export const ADMIN_AVATAR = 'admin';
export type Avatar = (typeof AVATARS)[number] | typeof ADMIN_AVATAR;

/** The shared account behind "Try the demo fan". Public on purpose: it can do no more than any other fan. */
export const DEMO_FAN = {
  email: 'fan@example.com',
  password: 'krikbuzz-fan-2026',
  name: 'Demo Fan',
  avatar: 'bat',
} as const satisfies { email: string; password: string; name: string; avatar: Avatar };

/** What the API shows of a user. Never includes the password hash. */
export interface PublicUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  /** Chosen at signup. Null: show the first letter of the name instead. */
  avatar: Avatar | null;
}

/** One row of the users list. Only admins get this. */
export interface AdminUser extends PublicUser {
  joinedAt: string;
  /** Since when this person can't post in the chat. Null: they can. */
  chatBannedAt: string | null;
  /** How many overs they have predicted. */
  predictions: number;
}

/** One user with everything the admin can see about them. */
export interface AdminUserDetail extends AdminUser {
  points: number;
  /** How many overs they got exactly right, how many one bucket away, and how many wrong. */
  exact: number;
  close: number;
  missed: number;
  messages: number;
  /** Newest first, at most 5. */
  latestMessages: { id: number; text: string; ts: string }[];
}

export type UserFilter = 'all' | 'fans' | 'banned';

export interface AdminUserPage {
  users: AdminUser[];
  /** How many users match, on all pages together. */
  total: number;
  page: number;
  pageSize: number;
}

export type AiFeature = 'commentary' | 'ask' | 'summary';

export interface AiUsage {
  feature: AiFeature;
  /** Calls made today, and how many this feature may make a day. */
  used: number;
  limit: number;
}

/** The numbers on the admin overview. */
export interface AdminStatus {
  /** Browsers with the match open right now, on all servers together. */
  fansOnline: number;
  users: number;
  banned: number;
  predictions: number;
  messages: number;
  ai: AiUsage[];
}

export type ChartRange = '24h' | '7d';

/** What happened in one hour or one day. `at` is the start in the admin's own time, such as 2026-12-25T18:00. */
export interface ActivityPoint {
  at: string;
  predictions: number;
  messages: number;
  users: number;
}

export interface OverPoint {
  over: number;
  runs: number;
  wickets: number;
}

/** How often fans chose this bucket, and how often it was exactly right. */
export interface PickPoint {
  bucket: Bucket;
  picks: number;
  exact: number;
}

/** The most fans at once in a quarter of an hour. `at` is a normal ISO time. */
export interface FansPoint {
  at: string;
  fans: number;
}

/** The graphs on the admin overview. */
export interface AdminCharts {
  activity: ActivityPoint[];
  picks: PickPoint[];
  /** The innings being played. */
  overs: OverPoint[];
  /** Always the last 24 hours. Starts at the first count we have. */
  fans: FansPoint[];
}

/** What an admin may change about a fan. Fields that are left out stay as they are. */
export interface UserChanges {
  name?: string;
  avatar?: Avatar | null;
  chatBanned?: boolean;
}

/** Reply to signup and login. */
export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface Prediction {
  innings: number;
  over: number;
  bucket: Bucket;
  /** void: the innings ended before this over was bowled. */
  status: 'pending' | 'scored' | 'void';
  /** Null until scored: 10 for the right bucket, 3 for the one next to it, otherwise 0. */
  points: number | null;
}

/** How many fans chose each bucket for one over. */
export type Votes = Record<Bucket, number>;

export interface LeaderboardRow {
  rank: number;
  userId: number;
  name: string;
  avatar: Avatar | null;
  points: number;
  /** How many overs this fan got exactly right. Breaks ties. */
  exact: number;
}

/** Sent over the WebSocket after each over, once its predictions are scored. */
export interface LeaderboardMessage {
  type: 'leaderboard';
  matchId: string;
  leaderboard: LeaderboardRow[];
}

/** Everything the server can send over the WebSocket. */
export type MatchEvent = BallMessage | LeaderboardMessage | ChatMessage | ChatDeletedMessage | SummaryMessage;

export interface ChatMessage {
  type: 'chat';
  matchId: string;
  id: number;
  userId: number;
  name: string;
  avatar: Avatar | null;
  text: string;
  ts: string;
}

/** An admin removed a message. */
export interface ChatDeletedMessage {
  type: 'chat-deleted';
  matchId: string;
  id: number;
}

export const CHAT_MAX_LENGTH = 300;

export const ASK_MAX_LENGTH = 200;

/** Reply to "Ask the match". */
export interface AskResponse {
  answer: string;
  /** The moment the answer belongs to, for example "82/3 after 9.4 overs". The match moves on every 2.5 s. */
  asOf: string;
  /** The facts behind the answer, worked out from the stored balls. Empty when the question can't be answered. */
  sources: string[];
}

/** `player` and `team` are null when it isn't about one player, for example about an over. */
export interface Highlight {
  text: string;
  player: string | null;
  team: string | null;
}

/** Written once, after an innings has ended. */
export interface InningsSummary {
  innings: number;
  battingTeam: string;
  /** The final score of the innings. */
  score: Score;
  summary: string;
  /** Always 3. */
  highlights: Highlight[];
  source: 'ai' | 'template';
}

export interface SummaryMessage extends InningsSummary {
  type: 'summary';
  matchId: string;
}
