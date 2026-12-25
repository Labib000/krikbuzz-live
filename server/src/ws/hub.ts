import { randomUUID } from 'node:crypto';
import { type IncomingMessage, type Server, STATUS_CODES } from 'node:http';
import type { Duplex } from 'node:stream';
import { type BallMessage, type MatchEvent, WS_PATH } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { WebSocket, WebSocketServer } from 'ws';
import { ballsAfter } from '../db/balls.js';
import type { Db } from '../db/client.js';
import { matches } from '../db/schema.js';
import { logger } from '../lib/logger.js';
import { ballDelay, ballsReplayed, fansConnected } from '../lib/metrics.js';
import { sinceSchema } from '../routes/matches.js';
import { matchChannel } from '../sim/publish.js';
import { rememberFans, REPORT_MS, reportFans } from './fans.js';

const HEARTBEAT_MS = 25_000;
/** A fan this many unsent bytes behind is too slow. We drop them; they reconnect with `since`. */
const MAX_UNSENT_BYTES = 1_000_000;

interface Client {
  ws: WebSocket;
  /** The last ball sent to this fan. Anything at or below it is a duplicate. */
  lastSeq: number;
  /** Live balls that arrive during the replay wait here. Null once the replay is done. */
  waiting: BallMessage[] | null;
  /** Did the fan answer the last ping? */
  alive: boolean;
}

/** All fans of one match on this server instance. */
interface Room {
  clients: Set<Client>;
  /** The last ball this room has seen, used to notice missing ones. */
  lastSeq: number;
  /** Balls are handled one after another, so loading a missing ball can't change the order. */
  queue: Promise<void>;
}

/** Sends every ball to every connected fan. Balls come from Redis, whichever instance bowled them. */
export class MatchHub {
  // noServer: we check the request ourselves before accepting it. Fans never send us large messages.
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  private readonly rooms = new Map<string, Room>();
  private readonly instanceId = randomUUID();
  private readonly report = setInterval(() => this.rooms.forEach((_room, matchId) => this.reportCount(matchId)), REPORT_MS);
  private readonly heartbeat = setInterval(() => this.pingAll(), HEARTBEAT_MS);

  /** `subscriber` needs its own Redis connection: a subscribed one can't run other commands, so those use `redis`. */
  constructor(
    private readonly db: Db,
    private readonly subscriber: Redis,
    private readonly redis: Redis,
  ) {}

  async start(server: Server) {
    this.subscriber.on('pmessage', (_pattern, channel, text) => this.onRedisMessage(channel, text));
    await this.subscriber.psubscribe(matchChannel('*'));
    server.on('upgrade', (req, socket, head) => {
      // The fan may disconnect while we check the request; without a listener that would crash us.
      socket.on('error', () => socket.destroy());
      this.onUpgrade(req, socket, head).catch((err: unknown) => {
        logger.error({ err }, 'websocket connection failed');
        refuse(socket, 500);
      });
    });
  }

  /** Tells every fan we are going away. Their browsers reconnect, to another instance or the new version. */
  async close() {
    clearInterval(this.heartbeat);
    clearInterval(this.report);
    const all = [...this.wss.clients];
    for (const ws of all) ws.close(1001, 'server restarting');
    // Give them a moment to say goodbye, then cut off whoever is left.
    const cutOff = setTimeout(() => all.forEach((ws) => ws.terminate()), 1000);
    await Promise.all(all.map((ws) => ws.readyState === WebSocket.CLOSED || new Promise((done) => ws.once('close', done))));
    clearTimeout(cutOff);
  }

  /** Checks /ws?matchId=<id>&since=<seq>, then turns the HTTP request into a WebSocket. */
  private async onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== WS_PATH) return refuse(socket, 404);

    const matchId = url.searchParams.get('matchId');
    const sinceText = url.searchParams.get('since');
    const since = sinceText === null ? null : sinceSchema.safeParse(sinceText);
    // Postgres can't search for a text with a NUL character.
    if (!matchId || matchId.includes('\0') || since?.success === false) return refuse(socket, 400);

    const [match] = await this.db.select({ lastSeq: matches.lastSeq }).from(matches).where(eq(matches.id, matchId));
    if (!match) return refuse(socket, 404);

    // No `since` means live balls only. A `since` from the future is treated as "up to date".
    const startAfter = Math.min(since?.data ?? match.lastSeq, match.lastSeq);
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.join(ws, matchId, startAfter, match.lastSeq).catch((err: unknown) => {
        logger.error({ err, matchId }, 'replay failed');
        ws.close(1011, 'replay failed'); // The fan reconnects and asks again.
      });
    });
  }

  /**
   * Sends missed balls first, then live ones, with no gap and no duplicate:
   *   1. join the room, so live balls start collecting in `waiting`
   *   2. send every ball after `since` from the database
   *   3. send what collected meanwhile, skipping balls already sent
   * A ball is saved before it is announced, so each one is in step 2, step 3 or both.
   */
  private async join(ws: WebSocket, matchId: string, since: number, matchLastSeq: number) {
    const client: Client = { ws, lastSeq: since, waiting: [], alive: true };
    let room = this.rooms.get(matchId);
    if (!room) this.rooms.set(matchId, (room = { clients: new Set(), lastSeq: matchLastSeq, queue: Promise.resolve() }));
    room.clients.add(client);
    fansConnected.inc();
    if (room.clients.size === 1) this.reportCount(matchId);

    ws.on('pong', () => (client.alive = true));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      room.clients.delete(client);
      fansConnected.dec();
      if (room.clients.size === 0 && this.rooms.get(matchId) === room) {
        this.rooms.delete(matchId);
        this.reportCount(matchId);
      }
    });

    for await (const batch of ballsAfter(this.db, matchId, since)) {
      if (ws.readyState !== WebSocket.OPEN) return;
      for (const ball of batch) sendBall(client, ball, JSON.stringify(ball));
      ballsReplayed.inc(batch.length);
      // Wait until this batch has left, so a slow fan never makes us hold a whole history in memory.
      await flushed(ws);
    }

    // There is no `await` from here on, so no live ball can slip in between.
    for (const ball of client.waiting ?? []) sendBall(client, ball, JSON.stringify(ball));
    client.waiting = null;
  }

  /** Tells the other instances how many fans we have, so nobody pays for AI lines that no one reads. */
  private reportCount(matchId: string) {
    const count = this.rooms.get(matchId)?.clients.size ?? 0;
    reportFans(this.redis, matchId, this.instanceId, count)
      .then(() => rememberFans(this.redis, matchId))
      .catch((err: unknown) => logger.warn({ err }, 'could not report fans'));
  }

  private onRedisMessage(channel: string, text: string) {
    const room = this.rooms.get(channel.slice(matchChannel('').length));
    if (!room) return; // Nobody on this instance is watching.
    const event = JSON.parse(text) as MatchEvent;
    if (event.type !== 'ball') {
      // Only balls are replayed and kept in order. Anything else goes straight to everyone.
      for (const client of room.clients) sendText(client, text);
      return;
    }
    const ball = event;
    room.queue = room.queue
      .then(() => this.deliver(room, ball, text))
      .catch((err: unknown) => logger.error({ err, seq: ball.seq }, 'could not deliver ball'));
  }

  private async deliver(room: Room, ball: BallMessage, text: string) {
    // Redis doesn't keep messages, so one can be lost while it reconnects. Load what is missing.
    if (ball.seq > room.lastSeq + 1) {
      for await (const batch of ballsAfter(this.db, ball.matchId, room.lastSeq)) {
        for (const missed of batch) this.broadcast(room, missed, JSON.stringify(missed));
      }
    }
    this.broadcast(room, ball, text);
    ballDelay.observe((Date.now() - Date.parse(ball.ts)) / 1000);
  }

  private broadcast(room: Room, ball: BallMessage, text: string) {
    room.lastSeq = Math.max(room.lastSeq, ball.seq);
    for (const client of room.clients) {
      if (client.waiting) client.waiting.push(ball);
      else sendBall(client, ball, text);
    }
  }

  /** A phone that lost signal never says goodbye. If it misses a ping, close its connection. */
  private pingAll() {
    for (const room of this.rooms.values()) {
      for (const client of room.clients) {
        if (!client.alive) {
          client.ws.terminate();
          continue;
        }
        client.alive = false;
        client.ws.ping();
      }
    }
  }
}

function sendBall(client: Client, ball: BallMessage, text: string) {
  if (ball.seq <= client.lastSeq) return; // Already sent.
  client.lastSeq = ball.seq;
  sendText(client, text);
}

function sendText(client: Client, text: string) {
  // The size check is for live fans: a replay is already sent in batches that wait for the fan.
  if (!client.waiting && client.ws.bufferedAmount > MAX_UNSENT_BYTES) client.ws.terminate();
  else client.ws.send(text);
}

/** Resolves when everything sent so far has been written out, or the connection is gone. */
function flushed(ws: WebSocket) {
  return new Promise<void>((resolve) => {
    if (ws.readyState !== WebSocket.OPEN) return resolve();
    // Frames go out in order, so once this ping is written, so is everything before it.
    ws.ping(undefined, undefined, () => resolve());
  });
}

/** Answers with a normal HTTP error instead of opening a WebSocket. */
function refuse(socket: Duplex, status: 400 | 404 | 500) {
  socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}
