import type { Pool } from 'pg';
import type { AppEnv } from '../config/env.js';
import { DEMO_MATCH_ID } from '../matches/seedData.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { bowlDelivery, type DeliveryHooks } from './deliveryService.js';

const SIM_TICK_LOCK_KEY = 42_026_002;

export interface TickResult {
  bowled: boolean;
  seq?: number;
  reason?: 'disabled' | 'busy' | 'not_due';
}

/**
 * Serverless-safe single-ball advancement guarded by a PostgreSQL advisory lock
 * and elapsed-time check against the latest committed ball. Prevents double-bowling
 * across concurrent Vercel Function instances even without Redis.
 */
export async function tickMatchIfDue(
  pool: Pool,
  bus: RealtimeBus,
  env: AppEnv,
  matchId: string = DEMO_MATCH_ID,
  hooks: DeliveryHooks = {},
): Promise<TickResult> {
  if (!env.SIMULATOR_ENABLED) {
    return { bowled: false, reason: 'disabled' };
  }

  const client = await pool.connect();
  let lockAcquired = false;
  try {
    const lockRes = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [SIM_TICK_LOCK_KEY],
    );
    lockAcquired = Boolean(lockRes.rows[0]?.locked);
    if (!lockAcquired) {
      return { bowled: false, reason: 'busy' };
    }

    const latestRes = await client.query<{ created_at: Date }>(
      `SELECT created_at
       FROM balls
       WHERE match_id = $1
       ORDER BY seq DESC
       LIMIT 1`,
      [matchId],
    );
    const latestTs = latestRes.rows[0]?.created_at?.getTime() ?? 0;
    const minIntervalMs = Math.max(500, Math.min(2800, env.BALL_INTERVAL_MS));
    if (latestTs > 0 && Date.now() - latestTs < minIntervalMs - 150) {
      return { bowled: false, reason: 'not_due' };
    }

    const res = await bowlDelivery(pool, bus, matchId, { hooks });
    return { bowled: true, seq: res.ball.seq };
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [SIM_TICK_LOCK_KEY]).catch(() => undefined);
    }
    client.release();
  }
}
