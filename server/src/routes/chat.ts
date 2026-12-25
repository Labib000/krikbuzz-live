import { CHAT_MAX_LENGTH, isSticker } from '@krikbuzz/shared';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Llm } from '../ai/llm.js';
import { isChatBanned } from '../admin/users.js';
import { deleteMessage, recentMessages, saveMessage } from '../chat/messages.js';
import { isAllowed } from '../chat/moderate.js';
import { takeChatSlot } from '../chat/rateLimit.js';
import type { Db } from '../db/client.js';
import { getMatch } from '../db/matches.js';
import { parseBody } from '../lib/parseBody.js';
import { currentUser, requireAdmin, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { publishEvent } from '../sim/publish.js';

const messageSchema = z.object({
  text: z.string().trim().min(1, 'Write a message').max(CHAT_MAX_LENGTH, `Use at most ${CHAT_MAX_LENGTH} characters`),
});
const idSchema = z.coerce.number().int().min(1).max(2_147_483_647);
const historySchema = z.object({ before: idSchema.optional() });

export function createChatRouter(db: Db, redis: Redis, jwtSecret: string, llm: Llm) {
  const router = Router();
  const auth = requireAuth(db, jwtSecret);

  router.get('/:id/chat', async (req, res) => {
    const match = await getMatch(db, req.params.id);
    const { before } = parseBody(historySchema, req.query);
    res.json({ messages: await recentMessages(db, match.id, before) });
  });

  router.post('/:id/chat', auth, async (req, res) => {
    const { text } = parseBody(messageSchema, req.body);
    const match = await getMatch(db, String(req.params.id));
    const user = currentUser(res);

    if (await isChatBanned(db, user.id)) throw new HttpError(403, 'You can’t post in the chat');

    // Before moderation, so spam can't use up the AI quota. Messages that get blocked count too.
    const waitMs = await takeChatSlot(redis, user.id);
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      res.set('Retry-After', String(seconds));
      throw new HttpError(429, `You are sending messages too fast. Try again in ${seconds} s`);
    }
    // We wrote the sticker texts ourselves, so they need no check.
    if (!isSticker(text) && !(await isAllowed(llm, redis, text))) {
      throw new HttpError(422, 'This message was blocked because it looks abusive');
    }

    const message = await saveMessage(db, match.id, user, text);
    await publishEvent(redis, message);
    res.status(201).json({ message });
  });

  router.delete('/:id/chat/:messageId', auth, requireAdmin, async (req, res) => {
    const matchId = String(req.params.id);
    const id = idSchema.safeParse(req.params.messageId);
    if (!id.success || !(await deleteMessage(db, matchId, id.data))) throw new HttpError(404, 'Message not found');
    await publishEvent(redis, { type: 'chat-deleted', matchId, id: id.data });
    res.json({ deleted: id.data });
  });

  return router;
}
