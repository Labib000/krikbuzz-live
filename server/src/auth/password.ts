import argon2 from 'argon2';

// argon2id is slow and uses memory on purpose, so stolen hashes are expensive to guess.
// 19 MiB and 2 passes is the OWASP minimum; more could exhaust a small server when many fans sign up at once.
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}

let dummyHash: Promise<string> | undefined;

/**
 * Pass null when the email is unknown. We still do the slow check, against a dummy
 * hash, so the response time doesn't reveal which emails have an account.
 */
export async function verifyPassword(hash: string | null, password: string): Promise<boolean> {
  dummyHash ??= hashPassword('dummy password');
  const matches = await argon2.verify(hash ?? (await dummyHash), password);
  return hash !== null && matches;
}
