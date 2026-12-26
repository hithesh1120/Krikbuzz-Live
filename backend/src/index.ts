import { createCommentaryWorker } from './ai/commentary.js';
import { enhanceAndBroadcastInningsSummary } from './ai/inningsSummary.js';
import { createAiAdapter } from './ai/provider.js';
import { seedAdminIfConfigured } from './auth/service.js';
import { parseEnv } from './config/env.js';
import { createDbPool, checkDatabaseHealth } from './database/pool.js';
import { runMigrations } from './database/migrate.js';
import { ensureDefaultFixturesSeeded } from './fixtures/repository.js';
import { ensureDemoMatchSeeded } from './matches/repository.js';
import { scoreCompletedOver, voidUncompletedPredictionsForInnings } from './predictions/service.js';
import { createLocalBus, createRedisBus } from './realtime/redis.js';
import { createOutboxWorker } from './realtime/outboxWorker.js';
import { createWsHub } from './realtime/wsHub.js';
import { createSimulatorRunner } from './simulator/runner.js';
import type { DeliveryHooks } from './simulator/deliveryService.js';
import { buildApp } from './app.js';

async function main(): Promise<void> {
  const env = parseEnv();

  const pool = env.DATABASE_URL ? createDbPool(env.DATABASE_URL) : null;
  if (pool) {
    const dbOk = await checkDatabaseHealth(pool);
    if (dbOk) {
      const mig = await runMigrations(pool);
      const demoStatus = await ensureDemoMatchSeeded(pool, env.DEMO_MAX_OVERS);
      const fixturesStatus = await ensureDefaultFixturesSeeded(pool);
      const adminStatus = await seedAdminIfConfigured(pool, env);
      console.log(
        JSON.stringify({
          event: 'bootstrap_ready',
          migrationsApplied: mig.applied.length,
          migrationsSkipped: mig.skipped.length,
          demoMatch: demoStatus,
          fixtures: fixturesStatus,
          adminSeed: adminStatus,
        }),
      );
    } else {
      console.warn(JSON.stringify({ event: 'database_unreachable' }));
    }
  } else {
    console.warn(JSON.stringify({ event: 'database_not_configured' }));
  }

  const bus = env.REDIS_URL ? createRedisBus(env.REDIS_URL) : createLocalBus();
  if (!env.REDIS_URL) {
    console.warn(
      JSON.stringify({
        event: 'redis_local_fallback',
        note: 'Single-instance in-process bus active; Redis required for multi-instance production.',
      }),
    );
  }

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

  const simulator = pool ? createSimulatorRunner(pool, bus, env, deliveryHooks) : null;
  const app = await buildApp({ env, pool, bus, deliveryHooks, ai, simulator });
  const wsHub = createWsHub(pool, bus, env.INSTANCE_ID);
  wsHub.attach(app.server);
  const outboxWorker = pool ? createOutboxWorker(pool, bus) : null;

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down gracefully');
    if (simulator) {
      await simulator.stop().catch(() => undefined);
    }
    if (outboxWorker) {
      outboxWorker.stop();
    }
    await wsHub.close().catch(() => undefined);
    await app.close().catch(() => undefined);
    await bus.close().catch(() => undefined);
    if (pool) {
      await pool.end().catch(() => undefined);
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
  if (outboxWorker) {
    outboxWorker.start();
  }
  if (simulator) {
    simulator.start();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
