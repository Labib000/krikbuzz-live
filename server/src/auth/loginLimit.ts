import type { Redis } from 'ioredis';

const MAX_FAILURES = 10;
const WINDOW_SECONDS = 15 * 60;

/**
 * Slows down password guessing: 10 wrong passwords for one email from one address
 * lock that pair out for 15 minutes. Correct logins and signups are never counted.
 */
export class LoginLimit {
  constructor(private readonly redis: Redis) {}

  private key(email: string, ip: string) {
    return `login-failures:${email}:${ip}`;
  }

  async isBlocked(email: string, ip: string): Promise<boolean> {
    return Number(await this.redis.get(this.key(email, ip))) >= MAX_FAILURES;
  }

  async recordFailure(email: string, ip: string): Promise<void> {
    const key = this.key(email, ip);
    // NX: the 15 minutes start at the first failure and are not extended by later ones.
    await this.redis.multi().incr(key).expire(key, WINDOW_SECONDS, 'NX').exec();
  }

  async clear(email: string, ip: string): Promise<void> {
    await this.redis.del(this.key(email, ip));
  }
}
