import { type BallMessage, buildInningsCard, firstInningsOfMatch, type Highlight, type InningsSummary, type Score } from '@krikbuzz/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { isAbusive } from '../chat/wordList.js';
import { ballsFromInnings, lastBallOf } from '../db/balls.js';
import type { Db } from '../db/client.js';
import { inningsSummaries } from '../db/schema.js';
import { logger } from '../lib/logger.js';
import { publishEvent } from '../sim/publish.js';
import { shortName, teamsFor } from '../sim/teams.js';
import { fansOnline } from '../ws/fans.js';
import { generateWithinBudget } from './budget.js';
import { isGrounded } from './check.js';
import { INVENTED } from './commentaryCheck.js';
import { biggestOver, count, type Fact, matchResult, summaryFacts } from './facts.js';
import type { Llm } from './llm.js';

const HIGHLIGHTS = 3;

const SYSTEM = `You write the summary of one finished innings of a simulated cricket match.
You get JSON with "facts": true sentences, each with an id.
Reply with:
- "summary": one or two lively sentences about the innings, at most 40 words, with the final score. If there is a "result" fact, say who won.
- "highlights": exactly 3, each one short sentence of at most 15 words. Each is about something different: another player, over or number.
- For the summary and for each highlight, "factIds" lists every fact you used for that text.
Rules:
- Use only the facts. Never use anything you know about the real players or teams.
- Copy numbers as digits and names exactly as in the facts. Never add up, compare by calculating or estimate.
- Call it "the innings". A team bats only once, so never write "their first innings" or "their second innings".
- Start every sentence with the name of a player or team, or with "Over". Use the past tense.
- Never describe what the facts don't say: no shot types, directions, fielders, crowd or weather. No emojis.`;

const textSchema = z.object({ text: z.string(), factIds: z.array(z.string()) });
const replySchema = z.object({ summary: textSchema, highlights: z.array(textSchema) });
type Written = z.infer<typeof textSchema>;
/** What we store. The score and players are added when it is sent, because the balls and names already hold them. */
type Texts = Pick<InningsSummary, 'summary' | 'source'> & { highlights: string[] };

/** Everything the text says must be in the facts it names. */
function isTrue({ text, factIds }: Written, facts: Fact[], maxLength: number) {
  const used = facts.filter((fact) => factIds.includes(fact.id));
  if (used.length === 0 || !text.trim() || text.length > maxLength || isAbusive(text) || INVENTED.test(text)) return false;
  // A team bats once per match: "their second innings" is wrong, even for the 2nd innings of the match.
  if (/\b(their|its) (1st|2nd|first|second) innings\b/i.test(text)) return false;
  // Who won is easy to get wrong with otherwise correct words.
  if (/\b(wins?|won|beat|beaten|victory|defeat(ed)?|lost the match)\b/i.test(text) && !used.some((fact) => fact.id === 'result')) return false;
  return isGrounded(text, used.map((fact) => fact.text).join(' '));
}

/** Highlights written by code. `about` is what each one is about, so we never show two about the same thing. */
function codeHighlights(balls: BallMessage[]): { text: string; about: string }[] {
  const { batting, bowling } = teamsFor(balls[0]!.innings);
  const card = buildInningsCard(balls, batting.name)!;
  const top = card.batting.reduce((best, row) => (row.runs > best.runs ? row : best));
  const bowler = card.bowling.reduce((best, row) => (row.wickets > best.wickets || (row.wickets === best.wickets && row.runs < best.runs) ? row : best));
  const over = biggestOver(balls);
  const fours = card.batting.reduce((sum, row) => sum + row.fours, 0);
  const sixes = card.batting.reduce((sum, row) => sum + row.sixes, 0);
  return [
    { text: `${top.player} made ${count(top.runs, 'run')} from ${count(top.balls, 'ball')}.`, about: top.player },
    { text: `${bowler.player} took ${count(bowler.wickets, 'wicket')} for ${count(bowler.runs, 'run')}.`, about: bowler.player },
    { text: `Over ${over.over} went for ${count(over.runs, 'run')}.`, about: `Over ${over.over} ` },
    { text: `${batting.name} hit ${count(fours, 'four')} and ${count(sixes, 'six')}.`, about: ' sixes' },
    { text: `${bowling.name} gave away ${count(card.extras, 'extra')}.`, about: ' extras' },
  ];
}

function codeSummary(balls: BallMessage[], before: BallMessage[]): string {
  const last = balls.at(-1)!;
  const { batting } = teamsFor(last.innings);
  const total = `${batting.name} finished on ${last.score.runs}/${last.score.wickets} in ${last.score.overs} overs.`;
  return last.innings % 2 === 0 && before.length > 0 ? `${total} ${matchResult(before.at(-1)!, last)}.` : total;
}

/** Keeps every true text the AI wrote and fills the gaps with our own. Always gives 3 highlights. */
export function combine(reply: z.infer<typeof replySchema> | null, balls: BallMessage[], before: BallMessage[]): Texts {
  const facts = summaryFacts(balls, before);
  const kept: Written[] = [];
  for (const highlight of reply?.highlights ?? []) {
    const isRepeat = kept.some((other) => other.text === highlight.text || other.factIds[0] === highlight.factIds[0]);
    if (kept.length < HIGHLIGHTS && !isRepeat && isTrue(highlight, facts, 140)) kept.push(highlight);
  }
  const highlights = kept.map((highlight) => highlight.text.trim());

  const ours = codeHighlights(balls);
  const fresh = ours.filter(({ about }) => !highlights.some((text) => `${text} `.toLowerCase().includes(about.toLowerCase())));
  // Fresh ones first. The rest only matter if the AI already mentioned almost everything.
  for (const { text } of [...fresh, ...ours]) {
    if (highlights.length < HIGHLIGHTS && !highlights.includes(text)) highlights.push(text);
  }

  const summaryIsTrue = reply !== null && isTrue(reply.summary, facts, 320);
  return {
    summary: summaryIsTrue ? reply.summary.text.trim() : codeSummary(balls, before),
    highlights,
    source: summaryIsTrue || kept.length > 0 ? 'ai' : 'template',
  };
}

/** One AI call for one finished innings. */
export async function writeSummary(llm: Llm, redis: Redis, balls: BallMessage[], before: BallMessage[], dailyCalls?: number): Promise<Texts> {
  const user = JSON.stringify({ facts: summaryFacts(balls, before) });
  const reply = await generateWithinBudget(llm, redis, 'summary', { system: SYSTEM, user, schema: replySchema, attemptMs: 8000 }, dailyCalls);
  return combine(reply, balls, before);
}

/** Finds the player a highlight is about, so the page can show a face: the first one it names. */
export function toHighlight(text: string, innings: number): Highlight {
  const { batting, bowling } = teamsFor(innings);
  let first: Highlight & { at: number } = { text, player: null, team: null, at: Infinity };
  // "Over 4, bowled by ..." is about the over.
  if (!text.startsWith('Over ')) {
    for (const team of [batting, bowling]) {
      for (const player of team.players) {
        const at = text.search(new RegExp(`\\b${shortName(player)}\\b`));
        if (at >= 0 && at < first.at) first = { text, player, team: team.name, at };
      }
    }
  }
  return { text, player: first.player, team: first.team };
}

function toSummary(innings: number, score: Score, { summary, highlights, source }: Texts): InningsSummary {
  return {
    innings,
    battingTeam: teamsFor(innings).batting.name,
    score,
    summary,
    highlights: highlights.map((text) => toHighlight(text, innings)),
    source,
  };
}

export async function latestSummaries(db: Db, matchId: string): Promise<InningsSummary[]> {
  const rows = await db
    .select()
    .from(inningsSummaries)
    .where(eq(inningsSummaries.matchId, matchId))
    .orderBy(desc(inningsSummaries.innings))
    .limit(2);
  return Promise.all(rows.map(async (row) => toSummary(row.innings, (await lastBallOf(db, matchId, row.innings)).score, row)));
}

/** Writes a summary after every innings, in the background. */
export class Summariser {
  /** The newest innings we know has a summary, so most calls end at once. */
  private done = 0;
  private busy = false;

  constructor(
    private readonly db: Db,
    private readonly redis: Redis,
    private readonly llm: Llm,
    private readonly matchId: string,
    private readonly dailyCalls?: number,
  ) {}

  /**
   * Call after every ball with the innings before the current one, without waiting for it. Because it
   * asks "is there a summary?" each time, a restart in between can't make us miss an innings. Never throws.
   */
  async run(innings: number): Promise<void> {
    if (innings < 1 || innings <= this.done || this.busy) return;
    this.busy = true;
    try {
      if (!(await this.exists(innings))) await this.write(innings);
      this.done = innings;
    } catch (err) {
      logger.warn({ err, innings }, 'could not write the innings summary, trying again after the next ball');
    } finally {
      this.busy = false;
    }
  }

  private async exists(innings: number) {
    const rows = await this.db
      .select({ innings: inningsSummaries.innings })
      .from(inningsSummaries)
      .where(and(eq(inningsSummaries.matchId, this.matchId), eq(inningsSummaries.innings, innings)));
    return rows.length > 0;
  }

  private async write(innings: number) {
    const all = await ballsFromInnings(this.db, this.matchId, firstInningsOfMatch(innings));
    const balls = all.filter((ball) => ball.innings === innings);
    const before = all.filter((ball) => ball.innings < innings);
    if (balls.length === 0) return;

    // Nobody is watching: don't spend a call.
    const isWatched = (await fansOnline(this.redis, this.matchId)) > 0;
    const texts = isWatched ? await writeSummary(this.llm, this.redis, balls, before, this.dailyCalls) : combine(null, balls, before);
    // The primary key decides: if another server was faster, nothing is saved or sent here.
    const saved = await this.db.insert(inningsSummaries).values({ matchId: this.matchId, innings, ...texts }).onConflictDoNothing().returning();
    if (saved.length === 0) return;
    await publishEvent(this.redis, { type: 'summary', matchId: this.matchId, ...toSummary(innings, balls.at(-1)!.score, texts) });
  }
}
