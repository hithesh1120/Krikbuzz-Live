import type { Pool } from 'pg';
import { withTransaction } from '../database/tx.js';
import type { RealtimeBus } from './redis.js';

interface OutboxRow {
  id: string;
  event_id: string;
  channel: string;
  payload: unknown;
  attempts: number;
}

export interface OutboxFlushResult {
  published: number;
  failed: number;
}

/**
 * Publishes any committed-but-unpublished outbox events to Redis/bus.
 * Uses FOR UPDATE SKIP LOCKED so multiple API instances never stall each other.
 * Duplicate publishes on edge failures are safe because clients deduplicate by eventId/seq.
 */
export async function flushOutboxOnce(
  pool: Pool,
  bus: RealtimeBus,
  batchSize: number = 50,
): Promise<OutboxFlushResult> {
  if (bus.mode === 'redis' && bus.isDegraded) {
    return { published: 0, failed: 0 };
  }

  let published = 0;
  let failed = 0;

  await withTransaction(pool, async (client) => {
    const { rows } = await client.query<OutboxRow>(
      `SELECT id, event_id, channel, payload, attempts
       FROM outbox_events
       WHERE published_at IS NULL
       ORDER BY created_at ASC, id ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [batchSize],
    );

    for (const row of rows) {
      try {
        await bus.publish(row.channel, JSON.stringify(row.payload));
        await client.query(
          `UPDATE outbox_events
           SET published_at = NOW(), attempts = attempts + 1, last_error = NULL
           WHERE id = $1`,
          [row.id],
        );
        published += 1;
      } catch (err) {
        await client.query(
          `UPDATE outbox_events
           SET attempts = attempts + 1, last_error = $2
           WHERE id = $1`,
          [row.id, err instanceof Error ? err.message : 'outbox_publish_failed'],
        );
        failed += 1;
      }
    }
  });

  return { published, failed };
}

export interface OutboxWorker {
  start(): void;
  stop(): void;
}

export function createOutboxWorker(
  pool: Pool,
  bus: RealtimeBus,
  intervalMs: number = 1500,
): OutboxWorker {
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await flushOutboxOnce(pool, bus);
    } catch {
      // Errors are retried on the next tick
    } finally {
      running = false;
    }
  };

  return {
    start() {
      if (timer) return;
      timer = setInterval(() => void tick(), intervalMs);
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
