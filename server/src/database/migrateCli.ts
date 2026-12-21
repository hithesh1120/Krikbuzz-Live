import { parseEnv } from '../config/env.js';
import { createDbPool } from './pool.js';
import { runMigrations } from './migrate.js';

async function main(): Promise<void> {
  const env = parseEnv();
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run migrations');
  }

  const pool = createDbPool(env.DATABASE_URL);
  try {
    const result = await runMigrations(pool);
    console.log(
      JSON.stringify({
        event: 'migrations_complete',
        applied: result.applied,
        skipped: result.skipped,
      }),
    );
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
