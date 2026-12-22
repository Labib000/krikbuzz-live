// Types shared by client and server. More are added as each feature is built.
export const WS_PATH = '/ws';

export type Role = 'fan' | 'admin';

/** Runs scored in one over, extras included. */
export type Bucket = '0-5' | '6-10' | '11+';

export type ExtraType = 'wide' | 'no-ball';

export interface Wicket {
  kind: 'bowled' | 'caught' | 'lbw' | 'run out';
  /** The batter who is out. */
  player: string;
}

/** Every error response has this shape. */
export interface ApiError {
  error: string;
}
