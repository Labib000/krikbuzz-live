// Runs two real servers against one database and one Redis, then stops one and crashes one.
//   npm run two-servers -w server      takes about a minute, needs `npm run infra:up`
// It uses its own database, Redis container and ports, and removes them at the end.
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import type { AuthResponse, BallMessage } from '@krikbuzz/shared';
import pg from 'pg';
import { BASE_DATABASE_URL } from '../test/test-db.js';
import { Fan } from './fan.js';

const run = promisify(execFile);
const FANS_PER_SERVER = 25;
const BALL_INTERVAL_MS = 2500;
const DATABASE = 'krikbuzz_two_servers';
const REDIS_CONTAINER = 'krikbuzz-two-servers-redis';
const REDIS_PORT = 6390;

const databaseUrl = new URL(BASE_DATABASE_URL);
databaseUrl.pathname = `/${DATABASE}`;

let failures = 0;
function check(passed: boolean, text: string) {
  if (!passed) failures++;
  console.log(`${passed ? '  ok  ' : ' FAIL '} ${text}`);
}

/** Waits until something is true. Throws after `ms`, because the next steps would make no sense. */
async function until(what: string, isTrue: () => boolean | Promise<boolean>, ms = 20_000) {
  const end = Date.now() + ms;
  while (!(await isTrue())) {
    if (Date.now() > end) throw new Error(`Timed out waiting until ${what}`);
    await sleep(50);
  }
}

/** One server process, just like one replica on Railway. */
class ServerProcess {
  readonly url: string;
  /** Null until it has logged whether it bowls. */
  isBowling: boolean | null = null;
  readonly errors: string[] = [];
  private child: ChildProcess | undefined;

  constructor(
    readonly name: string,
    private readonly port: number,
  ) {
    this.url = `http://127.0.0.1:${port}`;
  }

  get isRunning() {
    return this.child !== undefined && this.child.exitCode === null && this.child.signalCode === null;
  }

  async start() {
    this.isBowling = null;
    // Not the `tsx` command: that starts a second process, and a kill would hit the wrong one.
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: String(this.port),
        DATABASE_URL: databaseUrl.toString(),
        REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
        JWT_SECRET: 'only-for-the-two-server-test-0123456789',
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: 'only-for-this-test',
        // Empty, so this test never uses up the free AI quota.
        GEMINI_API_KEY: '',
        GROQ_API_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    this.child = child;
    createInterface({ input: child.stdout }).on('line', (line) => this.onLog(line));
    await until(`server ${this.name} is healthy`, async () => {
      if (!this.isRunning) throw new Error(`Server ${this.name} stopped while starting: ${this.errors.join(' ')}`);
      const reply = await fetch(`${this.url}/api/health`).catch(() => null);
      return reply?.ok === true;
    });
  }

  /** SIGTERM is a normal stop, as in a deploy. SIGKILL is a crash: the process can't clean up anything. */
  async stop(signal: 'SIGTERM' | 'SIGKILL') {
    if (!this.child || !this.isRunning) return;
    const exited = once(this.child, 'exit');
    this.child.kill(signal);
    await exited;
  }

  private onLog(line: string) {
    if (line.includes('this server is bowling now')) this.isBowling = true;
    else if (line.includes('another server is bowling now')) this.isBowling = false;
    // pino: 50 is an error, 60 is fatal.
    else if (/"level":[56]0/.test(line) || !line.startsWith('{')) this.errors.push(line);
  }
}

async function post(url: string, body: object, token?: string) {
  const reply = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  return { status: reply.status, body: (await reply.json()) as unknown };
}

async function onPostgres(sql: string) {
  const url = new URL(databaseUrl);
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  await client.query(sql).finally(() => client.end());
}

const a = new ServerProcess('A', 4101);
const b = new ServerProcess('B', 4102);
let redisStarted = false;
let databaseCreated = false;

/** Removes only what this script made. */
async function cleanUp() {
  await Promise.all([a.stop('SIGKILL'), b.stop('SIGKILL')]);
  if (redisStarted) await run('docker', ['rm', '-f', REDIS_CONTAINER]);
  redisStarted = false;
  if (databaseCreated) await onPostgres(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  databaseCreated = false;
}

/** The time without a new ball around the moment a server went away, as a fan on the other server saw it. */
function pauseAround(fan: Fan, stoppedAt: number) {
  const times = fan.balls.map((ball) => Date.parse(ball.ts));
  const next = times.findIndex((time) => time > stoppedAt);
  return times[next]! - times[next - 1]!;
}

async function main() {
  // Its own Redis: pub/sub ignores database numbers, so sharing one would send these balls to your dev site.
  // This also fails if the script is already running, before it touches the database.
  await run('docker', ['run', '-d', '--name', REDIS_CONTAINER, '-p', `127.0.0.1:${REDIS_PORT}:6379`, 'redis:7-alpine']);
  redisStarted = true;
  await until('Redis answers', async () => {
    const reply = await run('docker', ['exec', REDIS_CONTAINER, 'redis-cli', 'ping']).catch(() => null);
    return reply?.stdout.trim() === 'PONG';
  });
  await onPostgres(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  databaseCreated = true;
  await onPostgres(`CREATE DATABASE ${DATABASE}`);

  console.log('\n1. Two servers start at the same moment on an empty database');
  await Promise.all([a.start(), b.start()]);
  await until('both know who bowls', () => a.isBowling !== null && b.isBowling !== null);
  check(a.isBowling !== b.isBowling, `only one of them bowls (${a.isBowling ? 'A' : 'B'})`);

  console.log(`\n2. ${FANS_PER_SERVER} fans join each server`);
  const join = (server: ServerProcess, fans: Fan[]) => Promise.all(fans.map((fan) => fan.connect(server.url)));
  const newFans = () => Array.from({ length: FANS_PER_SERVER }, () => new Fan(0));
  const fansOnA = newFans();
  const fansOnB = newFans();
  const everyone = [...fansOnA, ...fansOnB];
  await Promise.all([join(a, fansOnA), join(b, fansOnB)]);
  await sleep(15_000);
  const soFar = Math.min(...everyone.map((fan) => fan.lastSeq));
  check(soFar >= 5 && everyone.every((fan) => fan.hasEveryBallUpTo(soFar)), `fans on both servers have all ${soFar} balls`);

  console.log('\n3. One account, used on both servers');
  // Not fan@example.com: every server creates that demo account at its start.
  const signup = await post(`${a.url}/api/auth/signup`, { email: 'two-servers@example.com', password: 'secret1', name: 'Fan' });
  const { token } = signup.body as AuthResponse;
  const me = await fetch(`${b.url}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  check(signup.status === 201 && me.status === 200, 'a login from A works on B');

  const text = 'Hello from server A';
  const chat = await post(`${a.url}/api/matches/demo/chat`, { text }, token);
  await sleep(1000);
  const readers = everyone.filter((fan) => fan.chats.filter((chat) => chat === text).length === 1).length;
  check(chat.status === 201 && readers === everyone.length, `a chat message sent to A reached ${readers}/${everyone.length} fans once`);

  const prediction = { innings: 1, over: 15, bucket: '6-10' };
  const both = await Promise.all([a, b].map((server) => post(`${server.url}/api/matches/demo/predictions`, prediction, token)));
  const statuses = both.map((reply) => reply.status).sort();
  check(statuses.join() === '201,409', `the same prediction sent to both at once: ${statuses.join(' and ')}`);

  console.log('\n4. The server that bowls is stopped normally, as in a deploy');
  const [first, second] = a.isBowling ? [a, b] : [b, a];
  const [firstFans, secondFans] = first === a ? [fansOnA, fansOnB] : [fansOnB, fansOnA];
  const stoppedAt = Date.now();
  await first.stop('SIGTERM');
  await join(second, firstFans);
  await until(`${second.name} bowls`, () => second.isBowling === true && secondFans[0]!.balls.some((ball) => Date.parse(ball.ts) > stoppedAt));
  const deployPause = pauseAround(secondFans[0]!, stoppedAt);
  check(deployPause < 3000, `${second.name} took over; ${deployPause} ms between two balls (limit 3000)`);

  console.log('\n5. The stopped server comes back');
  await first.start();
  for (const fan of firstFans) fan.drop();
  await join(first, firstFans);
  await sleep(6000);
  check(first.isBowling === false && second.isBowling === true, `${first.name} waits while ${second.name} keeps bowling`);

  console.log('\n6. The server that bowls crashes');
  const crashedAt = Date.now();
  await second.stop('SIGKILL');
  await join(first, secondFans);
  await until(`${first.name} bowls`, () => first.isBowling === true && firstFans[0]!.balls.some((ball) => Date.parse(ball.ts) > crashedAt));
  const crashPause = pauseAround(firstFans[0]!, crashedAt);
  check(crashPause < 6000, `${first.name} took over; ${crashPause} ms between two balls (limit 6000)`);
  await sleep(8000);

  console.log('\n7. Looking back at the whole match');
  const target = Math.max(...everyone.map((fan) => fan.lastSeq));
  await sleep(1000);
  for (const fan of everyone) fan.drop();
  const complete = everyone.filter((fan) => fan.hasEveryBallUpTo(target)).length;
  check(complete === everyone.length, `every ball from 1 to ${target}, once and in order: ${complete}/${everyone.length} fans`);

  const delays = everyone.flatMap((fan) => fan.delays).sort((x, y) => x - y);
  const slowest = delays.at(-1) ?? Infinity;
  check(slowest < 1000, `delay: median ${delays[Math.floor(delays.length / 2)]} ms, slowest ${slowest} ms (${delays.length} deliveries)`);

  const { balls } = (await (await fetch(`${first.url}/api/matches/demo/balls?since=0`)).json()) as { balls: BallMessage[] };
  check(balls.every((ball, i) => ball.seq === i + 1), `no gap in the ${balls.length} stored balls`);
  // Two servers bowling at once would store about twice as many. Each takeover may bowl one ball early.
  const seconds = (Date.parse(balls.at(-1)!.ts) - Date.parse(balls[0]!.ts)) / 1000;
  const most = Math.floor((seconds * 1000) / BALL_INTERVAL_MS) + 1 + 2;
  check(balls.length <= most, `never two bowlers: ${balls.length} balls in ${Math.round(seconds)} s (at most ${most})`);
  const errors = [...a.errors, ...b.errors];
  check(errors.length === 0, `errors in the server logs: ${errors.length}`);
  for (const error of errors.slice(0, 5)) console.log(`       ${error}`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void cleanUp().finally(() => process.exit(1)));
}
try {
  await main();
} catch (err) {
  failures++;
  console.error(err);
} finally {
  await cleanUp();
}
console.log(failures === 0 ? '\nPASS' : `\nFAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
