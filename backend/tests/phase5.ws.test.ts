import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { WebSocket } from 'ws';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { DEMO_PLAYERS, createInitialMatchState } from '../src/matches/seedData.js';
import { flushOutboxOnce } from '../src/realtime/outboxWorker.js';
import { createRedisBus, type RealtimeBus } from '../src/realtime/redis.js';
import { createWsHub, type WsHub } from '../src/realtime/wsHub.js';
import { bowlDelivery, matchChannel } from '../src/simulator/deliveryService.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const TEST_REDIS_URL = process.env.REDIS_URL;

const runIfInfra = TEST_DB_URL && TEST_REDIS_URL ? describe : describe.skip;

interface ReceivedBall {
  type: string;
  seq: number;
  cycleNumber?: number;
}

function openWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`WS connect timeout: ${url}`));
    }, 5000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function collectBalls(ws: WebSocket, targetCount: number, timeoutMs: number = 6000): Promise<ReceivedBall[]> {
  return new Promise((resolve, reject) => {
    const received: ReceivedBall[] = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${targetCount} balls; got ${received.length}: [${received.map((b) => b.seq).join(',')}]`));
    }, timeoutMs);

    const onMsg = (data: WebSocket.RawData) => {
      const parsed = JSON.parse(data.toString()) as ReceivedBall;
      if (parsed.type === 'ball' && typeof parsed.seq === 'number') {
        received.push(parsed);
        if (received.length >= targetCount) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(received);
        }
      }
    };
    ws.on('message', onMsg);
  });
}

function expectHttpReject(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('unexpected-response', (_req, res) => {
      resolve(res.statusCode ?? 0);
      ws.terminate();
    });
    ws.once('open', () => {
      ws.close();
      reject(new Error(`Expected HTTP rejection for ${url}`));
    });
    ws.once('error', () => {
      // ignore after unexpected-response
    });
  });
}

runIfInfra('Phase 5: native /ws, buffer-then-drain replay, outbox, and 2-instance Redis fan-out', () => {
  let pool: Pool;
  let busA: RealtimeBus;
  let busB: RealtimeBus;
  let appA: FastifyInstance;
  let appB: FastifyInstance;
  let hubA: WsHub;
  let hubB: WsHub;
  let urlA = '';
  let urlB = '';

  const matchId = `ws-test-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  beforeAll(async () => {
    const envA = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      REDIS_URL: TEST_REDIS_URL,
      INSTANCE_ID: 'api-A',
      JWT_SECRET: 'phase5-test-secret-key-at-least-32-chars-A',
      SIMULATOR_ENABLED: 'false',
    });
    const envB = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      REDIS_URL: TEST_REDIS_URL,
      INSTANCE_ID: 'api-B',
      JWT_SECRET: 'phase5-test-secret-key-at-least-32-chars-B',
      SIMULATOR_ENABLED: 'false',
    });

    pool = createDbPool(TEST_DB_URL!);
    await runMigrations(pool);

    // Seed isolated 1-over match so cycle rollovers happen fast
    const initialState = createInitialMatchState(
      DEMO_PLAYERS.map((p) => ({ ...p, id: `${matchId}_${p.id}` })),
      'DCB',
    );
    await pool.query(
      `INSERT INTO matches (
         id, title, home_team_id, home_team_name, away_team_id, away_team_name,
         status, is_simulated, max_overs, current_cycle, current_innings, next_seq, state_json
       )
       VALUES ($1, 'WS Test Match', 'DCB', 'Deccan Blaze', 'MRM', 'Marina Mariners',
               'live', TRUE, 1, 1, 1, 1, $2::jsonb)`,
      [matchId, JSON.stringify(initialState)],
    );
    for (const p of DEMO_PLAYERS) {
      await pool.query(
        `INSERT INTO players (id, match_id, team_id, display_name, role, batting_order, is_captain)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [`${matchId}_${p.id}`, matchId, p.teamId, p.displayName, p.role, p.battingOrder, p.isCaptain],
      );
    }

    busA = createRedisBus(TEST_REDIS_URL!);
    busB = createRedisBus(TEST_REDIS_URL!);
    appA = await buildApp({ env: envA, pool, bus: busA });
    appB = await buildApp({ env: envB, pool, bus: busB });

    hubA = createWsHub(pool, busA, 'api-A');
    hubB = createWsHub(pool, busB, 'api-B');
    hubA.attach(appA.server);
    hubB.attach(appB.server);

    const addrA = await appA.listen({ port: 0, host: '127.0.0.1' });
    const addrB = await appB.listen({ port: 0, host: '127.0.0.1' });
    urlA = addrA.replace('http://', 'ws://');
    urlB = addrB.replace('http://', 'ws://');
  });

  afterAll(async () => {
    await hubA.close();
    await hubB.close();
    await appA.close();
    await appB.close();
    await busA.close();
    await busB.close();
    await pool.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await pool.end();
  });

  it('rejects missing matchId, invalid since, and unknown match cleanly', async () => {
    expect(await expectHttpReject(`${urlA}/ws`)).toBe(400);
    expect(await expectHttpReject(`${urlA}/ws?matchId=${matchId}&since=-1`)).toBe(400);
    expect(await expectHttpReject(`${urlA}/ws?matchId=${matchId}&since=abc`)).toBe(400);
    expect(await expectHttpReject(`${urlA}/ws?matchId=does-not-exist`)).toBe(404);
  });

  it('delivers balls across two API instances via Redis Pub/Sub and supports live-only mode', async () => {
    // Bowl 1 ball before connecting live-only client
    await bowlDelivery(pool, busA, matchId, {
      delivery: { runsOffBat: 1, extraType: null, isWicket: false },
    });

    // Connect anonymously to Instance B with NO since (live-only)
    const wsB = await openWs(`${urlB}/ws?matchId=${matchId}`);
    const waitBall = collectBalls(wsB, 1);

    // Wait briefly for Redis subscription to settle
    await new Promise((r) => setTimeout(r, 150));

    // Bowl ball #2 on Instance A — must arrive on Instance B via Redis!
    await bowlDelivery(pool, busA, matchId, {
      delivery: { runsOffBat: 4, extraType: null, isWicket: false },
    });

    const received = await waitBall;
    wsB.close();

    expect(received).toHaveLength(1);
    expect(received[0]?.type).toBe('ball');
    expect(received[0]?.seq).toBe(2);
  });

  it('replays all balls across multiple cycles with zero gaps/duplicates under concurrent bowling', async () => {
    // Push match from seq 2 -> seq 13 (completing innings 1, innings 2, and entering cycle 2)
    for (let i = 0; i < 11; i++) {
      await bowlDelivery(pool, busA, matchId, {
        delivery: { runsOffBat: 1, extraType: null, isWicket: false },
      });
    }

    // Start replaying from since=0 on Instance B WHILE bowling 5 more deliveries concurrently on Instance A!
    const wsReplay = await openWs(`${urlB}/ws?matchId=${matchId}&since=0`);
    const waitAll = collectBalls(wsReplay, 18);

    const bowlPromise = (async () => {
      for (let i = 0; i < 5; i++) {
        await bowlDelivery(pool, busA, matchId, {
          delivery: { runsOffBat: 2, extraType: null, isWicket: false },
        });
      }
    })();

    const [received] = await Promise.all([waitAll, bowlPromise]);
    wsReplay.close();

    const seqs = received.map((b) => b.seq);
    expect(seqs).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(new Set(received.map((b) => b.cycleNumber))).toEqual(new Set([1, 2]));
  });

  it('replays only missed balls when reconnecting with since=<lastSeq>', async () => {
    // Bowl seq 19, 20, 21 while client is offline
    for (let i = 0; i < 3; i++) {
      await bowlDelivery(pool, busA, matchId, {
        delivery: { runsOffBat: 0, extraType: null, isWicket: false },
      });
    }

    const wsReconnect = await openWs(`${urlA}/ws?matchId=${matchId}&since=18`);
    const missed = await collectBalls(wsReconnect, 3);
    wsReconnect.close();

    expect(missed.map((b) => b.seq)).toEqual([19, 20, 21]);
  });

  it('flushes unpublished outbox events to Redis subscribers after transient failure', async () => {
    const ws = await openWs(`${urlB}/ws?matchId=${matchId}`);
    const receivedEvent = new Promise<{ type: string; eventId: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('outbox event timeout')), 5000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; eventId: string };
        if (msg.type === 'outbox_probe') {
          clearTimeout(timer);
          resolve(msg);
        }
      });
    });

    await new Promise((r) => setTimeout(r, 150));

    const eventId = randomUUID();
    await pool.query(
      `INSERT INTO outbox_events (event_id, match_id, channel, event_type, payload)
       VALUES ($1, $2, $3, 'outbox_probe', $4::jsonb)`,
      [eventId, matchId, matchChannel(matchId), JSON.stringify({ type: 'outbox_probe', eventId })],
    );

    const flush = await flushOutboxOnce(pool, busA);
    expect(flush.published).toBeGreaterThanOrEqual(1);

    const delivered = await receivedEvent;
    expect(delivered.eventId).toBe(eventId);
    ws.close();

    const check = await pool.query<{ published_at: Date | null }>(
      `SELECT published_at FROM outbox_events WHERE event_id = $1`,
      [eventId],
    );
    expect(check.rows[0]?.published_at).not.toBeNull();
  });
});
