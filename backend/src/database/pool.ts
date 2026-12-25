import { Pool } from 'pg';

export function createDbPool(databaseUrl: string): Pool {
  const isRemote =
    !databaseUrl.includes('localhost') &&
    !databaseUrl.includes('127.0.0.1') &&
    !databaseUrl.includes('@postgres:');

  const isServerless = process.env.VERCEL === '1';

  return new Pool({
    connectionString: databaseUrl,
    max: isServerless ? 5 : 15,
    idleTimeoutMillis: isServerless ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isRemote && !databaseUrl.includes('sslmode=disable')
      ? { rejectUnauthorized: false }
      : undefined,
  });
}

export async function checkDatabaseHealth(pool: Pool): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
