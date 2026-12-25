import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { buildApp } from '../src/app.js';
import { seedAdminIfConfigured } from '../src/auth/service.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { ensureDemoMatchSeeded } from '../src/matches/repository.js';
import { createLocalBus } from '../src/realtime/redis.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const runIfDb = TEST_DB_URL ? describe : describe.skip;

runIfDb('Phase 3 integration: auth & matches with PostgreSQL', () => {
  let pool: Pool;
  let app: FastifyInstance;
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const fanEmail = `fan-${suffix}@example.com`;
  const adminEmail = `admin-${suffix}@example.com`;
  const adminPassword = `AdminPass-${suffix}!`;
  let fanToken = '';

  beforeAll(async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      JWT_SECRET: 'integration-test-jwt-secret-at-least-32-chars',
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: adminPassword,
      ADMIN_NAME: 'Integration Admin',
    });

    pool = createDbPool(env.DATABASE_URL!);
    await runMigrations(pool);
    await ensureDemoMatchSeeded(pool, 5);
    await seedAdminIfConfigured(pool, env);

    app = await buildApp({ env, pool, bus: createLocalBus() });
    await app.ready();
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [fanEmail, adminEmail]);
    await app.close();
    await pool.end();
  });

  it('signs up a fan and ignores client-supplied admin role', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: {
        email: fanEmail,
        password: 'password123',
        name: 'Krik Fan',
        role: 'admin',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(typeof body.token).toBe('string');
    expect(body.user.email).toBe(fanEmail);
    expect(body.user.name).toBe('Krik Fan');
    expect(body.user.role).toBe('fan');
    expect(body.user.password_hash).toBeUndefined();
    fanToken = body.token;
  });

  it('rejects duplicate signup with HTTP 409', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: {
        email: fanEmail,
        password: 'password123',
        name: 'Duplicate Fan',
      },
    });

    expect(res.statusCode).toBe(409);
  });

  it('rejects invalid login with HTTP 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: fanEmail,
        password: 'wrong-password',
      },
    });

    expect(res.statusCode).toBe(401);
  });

  it('logs in the fan with HTTP 200 and resolves /api/auth/me', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: fanEmail,
        password: 'password123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginBody = loginRes.json();
    expect(loginBody.user.role).toBe('fan');

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${fanToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.email).toBe(fanEmail);
  });

  it('rejects unauthenticated /api/auth/me with HTTP 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/me' });
    expect(res.statusCode).toBe(401);
  });

  it('allows seeded admin login with role=admin', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: adminEmail,
        password: adminPassword,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.role).toBe('admin');
  });

  it('logs out and clears the session cookie', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('lists matches including demo', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/matches' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.matches)).toBe(true);
    const demo = body.matches.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toBeDefined();
    expect(demo.isSimulated).toBe(true);
    expect(demo.homeTeamId).toBe('DCB');
    expect(demo.awayTeamId).toBe('MRM');
  });

  it('returns demo match snapshot with 22 fictional players', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/matches/demo' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.id).toBe('demo');
    expect(body.players).toHaveLength(22);
    expect(typeof body.lastSeq).toBe('number');
    expect(body.predictionTarget).toBeTruthy();
  });

  it('returns 404 for unknown match and 400 for invalid since query', async () => {
    const missing = await app.inject({ method: 'GET', url: '/api/matches/unknown-xyz' });
    expect(missing.statusCode).toBe(404);

    const badSince = await app.inject({ method: 'GET', url: '/api/matches/demo/balls?since=-5' });
    expect(badSince.statusCode).toBe(400);

    const ballsOk = await app.inject({ method: 'GET', url: '/api/matches/demo/balls?since=0' });
    expect(ballsOk.statusCode).toBe(200);
    expect(Array.isArray(ballsOk.json().balls)).toBe(true);
  });
});
