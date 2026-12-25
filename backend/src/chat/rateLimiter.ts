import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max_count = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local current = redis.call('ZCARD', key)

if current < max_count then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window + 1000)
  return {1, 0}
else
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldest_ts = tonumber(oldest[2]) or now
  local wait_ms = (oldest_ts + window) - now
  if wait_ms < 1000 then wait_ms = 1000 end
  return {0, math.ceil(wait_ms / 1000)}
end
`;

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface ChatRateLimiter {
  check(userId: string): Promise<RateLimitDecision>;
}

/**
 * Rolling 10-second sliding-window limiter allowing max 5 messages per user.
 * Atomic in Redis across all API instances; falls back to in-memory only when Redis is absent.
 */
export function createChatRateLimiter(
  redis: Redis | null,
  options: { maxMessages?: number; windowMs?: number } = {},
): ChatRateLimiter {
  const maxMessages = options.maxMessages ?? 5;
  const windowMs = options.windowMs ?? 10_000;

  if (redis) {
    return {
      async check(userId: string): Promise<RateLimitDecision> {
        const key = `krikbuzz:rl:chat:${userId}`;
        const now = Date.now();
        const member = `${now}-${randomUUID()}`;
        const res = (await redis.eval(
          SLIDING_WINDOW_LUA,
          1,
          key,
          String(now),
          String(windowMs),
          String(maxMessages),
          member,
        )) as [number, number];
        return {
          allowed: Number(res[0]) === 1,
          retryAfterSeconds: Number(res[1]) || 0,
        };
      },
    };
  }

  // Local single-instance fallback strictly for dev/tests without Redis
  const buckets = new Map<string, number[]>();
  return {
    async check(userId: string): Promise<RateLimitDecision> {
      const now = Date.now();
      const cutoff = now - windowMs;
      const existing = (buckets.get(userId) ?? []).filter((ts) => ts > cutoff);
      if (existing.length < maxMessages) {
        existing.push(now);
        buckets.set(userId, existing);
        return { allowed: true, retryAfterSeconds: 0 };
      }
      const oldest = existing[0] ?? now;
      const waitSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      buckets.set(userId, existing);
      return { allowed: false, retryAfterSeconds: waitSec };
    },
  };
}
