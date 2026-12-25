import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { createCommentaryWorker } from './ai/commentary.js';
import { enhanceAndBroadcastInningsSummary } from './ai/inningsSummary.js';
import { createAiAdapter } from './ai/provider.js';
import { seedAdminIfConfigured } from './auth/service.js';
import { parseEnv, type AppEnv } from './config/env.js';
import { runMigrations } from './database/migrate.js';
import { checkDatabaseHealth, createDbPool } from './database/pool.js';
import { ensureDemoMatchSeeded, getBallsSince } from './matches/repository.js';
import { DEMO_MATCH_ID } from './matches/seedData.js';
import { scoreCompletedOver, voidUncompletedPredictionsForInnings } from './predictions/service.js';
import { createLocalBus, createRedisBus, type RealtimeBus } from './realtime/redis.js';
import { createWsHub, type WsHub } from './realtime/wsHub.js';
import { matchChannel, type DeliveryHooks } from './simulator/deliveryService.js';
import type { SimulatorController } from './simulator/runner.js';
import { tickMatchIfDue } from './simulator/tick.js';
import { buildApp } from './app.js';

export interface ServerlessRuntime {
  env: AppEnv;
  pool: Pool | null;
  bus: RealtimeBus;
  app: FastifyInstance;
  wsHub: WsHub;
  deliveryHooks: DeliveryHooks;
  simulator: SimulatorController;
}

let runtimePromise: Promise<ServerlessRuntime> | null = null;
let sharedPaused = false;

/**
 * Reconstructs the original /api/... request URL when Vercel rewrites
 * /api/:path* -> /api/index?__vpath=:path*.
 */
export function restoreVercelApiUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '/';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'http://localhost');
  } catch {
    return rawUrl;
  }

  const vpath = parsed.searchParams.get('__vpath');
  if (vpath === null) {
    return rawUrl;
  }

  parsed.searchParams.delete('__vpath');
  const cleanSubpath = vpath.replace(/^\/+/, '');
  const qs = parsed.searchParams.toString();
  return `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`;
}

async function initRuntime(): Promise<ServerlessRuntime> {
  const env = parseEnv();
  const pool = env.DATABASE_URL ? createDbPool(env.DATABASE_URL) : null;

  if (pool) {
    const dbOk = await checkDatabaseHealth(pool);
    if (dbOk) {
      await runMigrations(pool);
      await ensureDemoMatchSeeded(pool, env.DEMO_MAX_OVERS);
      await seedAdminIfConfigured(pool, env);
    } else {
      console.warn(JSON.stringify({ event: 'database_unreachable' }));
    }
  } else {
    console.warn(JSON.stringify({ event: 'database_not_configured' }));
  }

  const bus = env.REDIS_URL ? createRedisBus(env.REDIS_URL) : createLocalBus();
  const ai = createAiAdapter(env);
  const commentaryWorker = pool ? createCommentaryWorker(pool, bus, ai) : null;

  const deliveryHooks: DeliveryHooks = pool
    ? {
        onBallCommitted: (res) => {
          commentaryWorker?.enqueue(res.ball);
        },
        onOverCompleted: async (info) => {
          await scoreCompletedOver(pool, bus, info);
        },
        onInningsCompleted: async (info) => {
          await voidUncompletedPredictionsForInnings(pool, {
            matchId: info.matchId,
            cycleNumber: info.cycleNumber,
            innings: info.innings,
          });
          await enhanceAndBroadcastInningsSummary(pool, bus, ai, info);
        },
      }
    : {};

  // Lightweight serverless controller so AdminDrawer pause/resume endpoints remain functional.
  const simulator: SimulatorController = {
    start() {
      // Request/connection-driven in serverless mode; no always-on interval.
    },
    async stop() {
      sharedPaused = true;
    },
    pause() {
      sharedPaused = true;
    },
    resume() {
      sharedPaused = false;
    },
    isPaused() {
      return sharedPaused;
    },
    isLeader() {
      return false;
    },
  };

  const app = await buildApp({
    env,
    pool,
    bus,
    disableStatic: true,
    deliveryHooks,
    ai,
    simulator,
  });
  await app.ready();

  const wsHub = createWsHub(pool, bus, env.INSTANCE_ID);

  return {
    env,
    pool,
    bus,
    app,
    wsHub,
    deliveryHooks,
    simulator,
  };
}

export function getServerlessRuntime(): Promise<ServerlessRuntime> {
  if (!runtimePromise) {
    runtimePromise = initRuntime().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

export async function handleHttpRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const runtime = await getServerlessRuntime();
  req.url = restoreVercelApiUrl(req.url);
  runtime.app.server.emit('request', req, res);
}

/**
 * Returns a Node.js http.Server compatible with Vercel Functions native WebSockets
 * (Fluid Compute). Runs a connection-scoped tick loop only while at least one viewer
 * is connected, and relays DB-committed balls across instances even without Redis.
 */
export function createWebSocketServer(): Server {
  let attachedHub: WsHub | null = null;
  let tickTimer: NodeJS.Timeout | null = null;
  let lastRelayedSeq = 0;
  let ticking = false;
  const reemittedUpgrades = new WeakSet<IncomingMessage>();

  const ensureActiveTicker = (runtime: ServerlessRuntime) => {
    if (tickTimer || !runtime.pool) return;
    const pool = runtime.pool;
    const intervalMs = Math.max(500, Math.min(2800, runtime.env.BALL_INTERVAL_MS));

    tickTimer = setInterval(() => {
      if (ticking) return;
      const stats = runtime.wsHub.getStats();
      if (stats.connections <= 0) {
        if (tickTimer) {
          clearInterval(tickTimer);
          tickTimer = null;
        }
        return;
      }

      ticking = true;
      void (async () => {
        try {
          if (runtime.env.SIMULATOR_ENABLED && !runtime.simulator.isPaused()) {
            const tickRes = await tickMatchIfDue(
              pool,
              runtime.bus,
              runtime.env,
              DEMO_MATCH_ID,
              runtime.deliveryHooks,
            );
            if (tickRes.bowled && typeof tickRes.seq === 'number') {
              lastRelayedSeq = Math.max(lastRelayedSeq, tickRes.seq);
            }
          }

          // When running without Redis across multiple serverless instances,
          // relay any balls committed by another instance to this local room.
          if (runtime.bus.mode === 'local') {
            if (lastRelayedSeq === 0) {
              const latest = await pool.query<{ seq: number }>(
                'SELECT COALESCE(MAX(seq), 0)::int AS seq FROM balls WHERE match_id = $1',
                [DEMO_MATCH_ID],
              );
              lastRelayedSeq = latest.rows[0]?.seq ?? 0;
            } else {
              const missed = await getBallsSince(pool, DEMO_MATCH_ID, lastRelayedSeq, 50);
              for (const ball of missed) {
                lastRelayedSeq = Math.max(lastRelayedSeq, ball.seq);
                await runtime.bus.publish(
                  matchChannel(DEMO_MATCH_ID),
                  JSON.stringify({
                    type: 'ball',
                    seq: ball.seq,
                    matchId: DEMO_MATCH_ID,
                    cycleNumber: ball.cycleNumber,
                    ball,
                    scoreSnapshot: ball.scoreSnapshot,
                  }),
                );
              }
            }
          }
        } catch {
          // Retry on next active interval
        } finally {
          ticking = false;
        }
      })();
    }, intervalMs);
  };

  const server = createServer((req, res) => {
    // Plain HTTP hit on /api/ws returns a small status JSON so health checks don't hang.
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, transport: 'websocket' }));
    void req;
  });

  server.on('upgrade', (req, socket, head) => {
    if (reemittedUpgrades.has(req)) return;
    void (async () => {
      try {
        const runtime = await getServerlessRuntime();
        if (!attachedHub) {
          attachedHub = runtime.wsHub;
          attachedHub.attach(server);
          reemittedUpgrades.add(req);
          server.emit('upgrade', req, socket, head);
        }
        ensureActiveTicker(runtime);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Server initialization failed';
        socket.write(
          `HTTP/1.1 500 Internal Server Error\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n${message}`,
        );
        socket.destroy();
      }
    })();
  });

  server.on('close', () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  });

  return server;
}
