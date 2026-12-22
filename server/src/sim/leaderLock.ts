import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

// Redis runs a script as one step, so nothing can happen between the check and the change.
// Take the lock if it is free, or extend it if it is already ours.
const HOLD = `
local owner = redis.call('get', KEYS[1])
if owner and owner ~= ARGV[1] then return 0 end
redis.call('set', KEYS[1], ARGV[1], 'PX', ARGV[2])
return 1`;

// Delete the lock only if it is ours.
const RELEASE = `
if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end
return 0`;

/**
 * Decides which server instance runs the simulator. The lock expires by itself,
 * so if the leader crashes, another instance takes over a few seconds later.
 */
export class LeaderLock {
  private readonly id = randomUUID();

  constructor(
    private readonly redis: Redis,
    private readonly key: string,
    private readonly ttlMs = 5000,
  ) {}

  /** Call before every ball. True means this instance is the leader. */
  async hold(): Promise<boolean> {
    return (await this.redis.eval(HOLD, 1, this.key, this.id, this.ttlMs)) === 1;
  }

  async release(): Promise<void> {
    await this.redis.eval(RELEASE, 1, this.key, this.id);
  }
}
