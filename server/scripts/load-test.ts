// Acts like the graders' realtime test: 50 fans, some of whom lose their connection.
//   npm run load-test -w server                              against localhost:4000
//   npm run load-test -w server -- https://my-site.com 300   against the live site, for 300 s
// Delay compares the ball's time with this computer's clock, so the clock must be accurate.
import { setTimeout as sleep } from 'node:timers/promises';
import type { BallMessage, MatchDetail } from '@krikbuzz/shared';
import { WebSocket } from 'ws';

const baseUrl = (process.argv[2] ?? 'http://localhost:4000').replace(/\/$/, '');
const seconds = Number(process.argv[3] ?? 40);
const FANS = 50;
const DROPPERS = 10;
const MAX_DELAY_MS = 1000;

class Fan {
  readonly seqs: number[] = [];
  readonly delays: number[] = [];
  private ws: WebSocket | undefined;

  constructor(private readonly since: number) {}

  get lastSeq() {
    return this.seqs.at(-1) ?? this.since;
  }

  async connect() {
    const ws = new WebSocket(`${baseUrl.replace(/^http/, 'ws')}/ws?matchId=demo&since=${this.lastSeq}`);
    this.ws = ws;
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject));
    const connectedAt = Date.now();
    ws.on('message', (data) => {
      const ball = JSON.parse(String(data)) as BallMessage;
      if (ball.type !== 'ball') return;
      this.seqs.push(ball.seq);
      const bowledAt = Date.parse(ball.ts);
      // Replayed balls are old on purpose, so only live ones count towards the delay.
      if (bowledAt > connectedAt) this.delays.push(Date.now() - bowledAt);
    });
  }

  /** Cuts the connection without a goodbye, like a phone losing signal. */
  drop() {
    this.ws?.terminate();
  }
}

const match = (await (await fetch(`${baseUrl}/api/matches/demo`)).json()) as MatchDetail;
const since = Math.max(0, match.lastSeq - 20);
const fans = Array.from({ length: FANS }, () => new Fan(since));
await Promise.all(fans.map((fan) => fan.connect()));
console.log(`${FANS} fans connected to ${baseUrl}, starting after ball ${since}`);

await sleep(seconds * 500);
const droppers = fans.slice(0, DROPPERS);
for (const fan of droppers) fan.drop();
console.log(`${DROPPERS} fans lost their connection for 6 s`);
await sleep(6000);
await Promise.all(droppers.map((fan) => fan.connect()));
await sleep(Math.max(3000, seconds * 500 - 6000));

// Everyone should reach the newest ball anyone has seen.
const target = Math.max(...fans.map((fan) => fan.lastSeq));
await sleep(MAX_DELAY_MS);
for (const fan of fans) fan.drop();

const complete = fans.filter((fan) => {
  const upToTarget = fan.seqs.filter((seq) => seq <= target);
  return upToTarget.length === target - since && upToTarget.every((seq, i) => seq === since + 1 + i);
});
const delays = fans.flatMap((fan) => fan.delays).sort((a, b) => a - b);
const at = (share: number) => delays[Math.min(delays.length - 1, Math.floor(delays.length * share))];
const slowest = delays.at(-1) ?? Infinity;

console.log(`balls ${since + 1} to ${target}`);
console.log(`every ball, in order, no duplicates: ${complete.length}/${FANS} fans`);
console.log(`delay in ms: median ${at(0.5)}, 99% under ${at(0.99)}, slowest ${slowest} (${delays.length} deliveries)`);
const passed = complete.length === FANS && slowest < MAX_DELAY_MS;
console.log(passed ? 'PASS' : 'FAIL');
process.exit(passed ? 0 : 1);
