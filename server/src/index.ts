import { seedAdminIfConfigured } from './auth/service.js';
import { parseEnv } from './config/env.js';
import { createDbPool, checkDatabaseHealth } from './database/pool.js';
import { runMigrations } from './database/migrate.js';
import { ensureDemoMatchSeeded } from './matches/repository.js';
import { createLocalBus, createRedisBus } from './realtime/redis.js';
import { createSimulatorRunner } from './simulator/runner.js';
import { buildApp } from './app.js';

async function main(): Promise<void> {
  const env = parseEnv();

  const pool = env.DATABASE_URL ? createDbPool(env.DATABASE_URL) : null;
  if (pool) {
    const dbOk = await checkDatabaseHealth(pool);
    if (dbOk) {
      const mig = await runMigrations(pool);
      const demoStatus = await ensureDemoMatchSeeded(pool, env.DEMO_MAX_OVERS);
      const adminStatus = await seedAdminIfConfigured(pool, env);
      console.log(
        JSON.stringify({
          event: 'bootstrap_ready',
          migrationsApplied: mig.applied.length,
          migrationsSkipped: mig.skipped.length,
          demoMatch: demoStatus,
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

  const app = await buildApp({ env, pool, bus });
  const simulator = pool ? createSimulatorRunner(pool, bus, env) : null;

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down gracefully');
    if (simulator) {
      await simulator.stop().catch(() => undefined);
    }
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
  if (simulator) {
    simulator.start();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
