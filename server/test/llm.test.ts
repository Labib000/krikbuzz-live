import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HttpLlm, type Model } from '../src/ai/llm.js';

const A: Model = { provider: 'groq', id: 'a' };
const B: Model = { provider: 'gemini', id: 'b' };
const request = {
  models: [A, B],
  system: 'rules',
  user: 'text',
  schema: z.object({ ok: z.boolean() }),
  timeoutMs: 300,
  attemptMs: 100,
};
const reply = (content: string) => Response.json({ choices: [{ message: { content } }] });

/** An Llm whose models answer from the given functions, plus the list of models called. */
function withReplies(replies: Record<string, (signal: AbortSignal) => Response | Promise<Response>>, keys = { groq: 'k', gemini: 'k' }) {
  const called: string[] = [];
  const fetchFn = (async (_url, init) => {
    const { model } = JSON.parse(String(init?.body)) as { model: string };
    called.push(model);
    return replies[model]!(init!.signal!);
  }) as typeof fetch;
  return { llm: new HttpLlm(keys, fetchFn), called };
}

describe('HttpLlm', () => {
  it('uses the first model when it works', async () => {
    const { llm, called } = withReplies({ a: () => reply('{"ok":true}') });
    expect(await llm.generateJson(request)).toEqual({ ok: true });
    expect(called).toEqual(['a']);
  });

  it.each([
    ['an error', () => new Response('', { status: 500 })],
    ['broken JSON', () => reply('sorry, I can not')],
    ['the wrong shape', () => reply('{"ok":"yes"}')],
    ['an empty reply', () => Response.json({})],
    ['no reply in time', (signal: AbortSignal) => new Promise<Response>((_, reject) => signal.addEventListener('abort', () => reject(new Error('timeout'))))],
  ])('tries the next model after %s', async (_name, broken) => {
    const { llm, called } = withReplies({ a: broken, b: () => reply('{"ok":true}') });
    expect(await llm.generateJson(request)).toEqual({ ok: true });
    expect(called).toEqual(['a', 'b']);
  });

  it('stops asking a model that is out of quota', async () => {
    const { llm, called } = withReplies({
      a: () => new Response('', { status: 429, headers: { 'retry-after': '60' } }),
      b: () => reply('{"ok":true}'),
    });
    await llm.generateJson(request);
    await llm.generateJson(request);
    expect(called).toEqual(['a', 'b', 'b']);
  });

  it('returns null when nothing works, and skips services without a key', async () => {
    const { llm, called } = withReplies({ a: () => new Response('', { status: 500 }) }, { groq: 'k', gemini: '' });
    expect(await llm.generateJson(request)).toBeNull();
    expect(called).toEqual(['a']);
  });
});
