import { eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { matches } from '../db/schema.js';
import { logger } from '../lib/logger.js';
import { lookAhead, type UpcomingBall } from '../sim/ballRng.js';
import { fansOnline } from '../ws/fans.js';
import { generateWithinBudget } from './budget.js';
import { ballFacts, isTrueLine } from './commentaryCheck.js';
import type { Llm } from './llm.js';

const SYSTEM = `You are a live cricket commentator. You get JSON with a list of balls, each with a number and its facts.
Write one short, lively line for every ball, at most 15 words, in English.
Rules:
- Use only the facts of that ball. The match is simulated: never use anything you know about the real players.
- Start every line with the bowler's or the batter's name, spelled as in the facts. No other names than those in the facts.
- Say what happened. A four must be called "FOUR", a six "SIX", a wicket must say "OUT" and how, a wide "wide", a no-ball "no-ball". Never use these words when it didn't happen.
- Write numbers as digits, copied from the facts. Mention the score or the runs needed only now and then.
- Never describe what the facts don't say: no shot type, direction, fielders, kind of delivery, crowd or weather.
- Vary the wording from line to line. No emojis.
Reply with one entry per ball, using the same ball numbers.`;

const replySchema = z.object({ lines: z.array(z.object({ ball: z.number().int(), line: z.string() })) });

export interface WrittenLine extends UpcomingBall {
  /** Null if the AI wrote nothing for this ball. */
  line: string | null;
  ok: boolean;
}

/** One AI call for all the given balls. Each line is checked against its own ball. Null when no AI answered. */
export async function writeLines(llm: Llm, redis: Redis, balls: UpcomingBall[], dailyCalls?: number): Promise<WrittenLine[] | null> {
  const user = JSON.stringify({ balls: balls.map(({ delivery }, i) => ({ ball: i + 1, facts: ballFacts(delivery) })) });
  // Slow is fine: the lines are for the over after this one.
  const reply = await generateWithinBudget(llm, redis, 'commentary', { system: SYSTEM, user, schema: replySchema, attemptMs: 7000 }, dailyCalls);
  if (!reply) return null;
  return balls.map((ball, i) => {
    const line = reply.lines.find((entry) => entry.ball === i + 1)?.line.trim() ?? null;
    return { ...ball, line, ok: line !== null && isTrueLine(line, ball.delivery) };
  });
}

/**
 * Prepares AI commentary one over ahead, with one call per over. Finished lines wait in memory,
 * so a ball never waits for the AI: if its line isn't there, it goes out with a template line.
 */
export class Commentator {
  private readonly lines = new Map<number, string>();
  /** The last ball we asked for, whether or not its line was good. We never ask twice. */
  private askedUntil = 0;
  private busy = false;

  constructor(
    private readonly db: Db,
    private readonly redis: Redis,
    private readonly llm: Llm,
    private readonly matchId: string,
    private readonly dailyCalls?: number,
  ) {}

  lineFor(matchId: string, seq: number): string | undefined {
    return matchId === this.matchId ? this.lines.get(seq) : undefined;
  }

  /** Call after every ball, without waiting for it. Usually there is nothing to do. Never throws. */
  async prepare(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const [match] = await this.db.select().from(matches).where(eq(matches.id, this.matchId));
      if (!match?.state) return;
      for (const seq of this.lines.keys()) if (seq <= match.lastSeq) this.lines.delete(seq);

      const { state, seed, lastSeq } = match;
      // At the start of an over this is the over after it. When the first fan arrives, also the rest of this one.
      const balls = lookAhead({ state, seed, lastSeq }).filter((ball) => ball.seq > this.askedUntil);
      if (balls.length === 0 || (await fansOnline(this.redis, this.matchId)) === 0) return;

      this.askedUntil = balls.at(-1)!.seq;
      const written = await writeLines(this.llm, this.redis, balls, this.dailyCalls);
      for (const { seq, line, ok } of written ?? []) if (ok) this.lines.set(seq, line!);
    } catch (err) {
      logger.warn({ err }, 'could not prepare commentary');
    } finally {
      this.busy = false;
    }
  }
}
