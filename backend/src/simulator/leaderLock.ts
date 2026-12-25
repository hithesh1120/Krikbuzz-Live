import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

const RENEW_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
else
  return 0
end
`;

const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export interface LeaderLease {
  readonly key: string;
  readonly token: string;
  readonly isLocalFallback: boolean;
  acquire(): Promise<boolean>;
  renew(): Promise<boolean>;
  release(): Promise<void>;
  isHeld(): Promise<boolean>;
}

export function createLeaderLease(
  redis: Redis | null,
  key: string,
  ttlMs: number = 10_000,
  token: string = randomUUID(),
): LeaderLease {
  if (!redis) {
    let held = false;
    return {
      key,
      token,
      isLocalFallback: true,
      async acquire() {
        held = true;
        return true;
      },
      async renew() {
        return held;
      },
      async release() {
        held = false;
      },
      async isHeld() {
        return held;
      },
    };
  }

  return {
    key,
    token,
    isLocalFallback: false,
    async acquire() {
      const result = await redis.set(key, token, 'PX', ttlMs, 'NX');
      return result === 'OK';
    },
    async renew() {
      const result = await redis.eval(RENEW_SCRIPT, 1, key, token, String(ttlMs));
      return Number(result) === 1;
    },
    async release() {
      await redis.eval(RELEASE_SCRIPT, 1, key, token);
    },
    async isHeld() {
      const current = await redis.get(key);
      return current === token;
    },
  };
}
