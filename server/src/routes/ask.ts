import { ASK_MAX_LENGTH, firstInningsOfMatch } from '@krikbuzz/shared';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { askMatch } from '../ai/ask.js';
import type { Llm } from '../ai/llm.js';
import { ballsFromInnings } from '../db/balls.js';
import type { Db } from '../db/client.js';
import { getMatch } from '../db/matches.js';
import { parseBody } from '../lib/parseBody.js';
import { takeSlot } from '../lib/rateLimit.js';
import { HttpError } from '../middleware/errors.js';
import { newInnings } from '../sim/engine.js';

const questionSchema = z.object({
  question: z.string().trim().min(1, 'Ask a question').max(ASK_MAX_LENGTH, `Use at most ${ASK_MAX_LENGTH} characters`),
});
const LIMIT = 20;
const WINDOW_MS = 60_000;

/** "Ask the match". No login needed, so the limit is per address. */
export function createAskRouter(db: Db, redis: Redis, llm: Llm) {
  const router = Router();

  router.post('/:id/ask', async (req, res) => {
    const { question } = parseBody(questionSchema, req.body);
    const match = await getMatch(db, req.params.id);

    const waitMs = await takeSlot(redis, `ask-rate:${req.ip}`, LIMIT, WINDOW_MS);
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      res.set('Retry-After', String(seconds));
      throw new HttpError(429, `That’s a lot of questions. Try again in ${seconds} s`);
    }

    // The match before this one is needed for "who won the last match?".
    const balls = await ballsFromInnings(db, match.id, firstInningsOfMatch(match.state?.innings ?? 1) - 2);
    // A ball may have been bowled between the two queries. Leave it out, so score and balls always agree.
    const known = balls.filter((ball) => ball.seq <= match.lastSeq);
    res.json(await askMatch(llm, redis, question, match.state ?? newInnings(1, null), known));
  });

  return router;
}
