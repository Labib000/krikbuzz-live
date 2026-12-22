import type { JsonRequest, Llm } from '../src/ai/llm.js';

/** Behaves as if every AI model is down. Tests never call a real model. */
export const noAi: Llm = { generateJson: async () => null };

/** Answers from a function and remembers what it was asked. */
export function fakeAi(answer: (user: string) => unknown) {
  const asked: string[] = [];
  const llm: Llm = {
    async generateJson<T>(request: JsonRequest<T>) {
      asked.push(request.user);
      return request.schema.parse(answer(request.user));
    },
  };
  return { llm, asked };
}
