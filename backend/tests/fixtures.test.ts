import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/auth/password.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { ensureDefaultFixturesSeeded } from '../src/fixtures/repository.js';
import { createLocalBus } from '../src/realtime/redis.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const runIfDb = TEST_DB_URL ? describe : describe.skip;

runIfDb('fixtures API: public listing, seed data, and admin-only RBAC CRUD/sync', () => {
  let pool: Pool;
  let app: FastifyInstance;
  let fanToken = '';
  let adminToken = '';
  let createdFixtureId = '';
  const suffix = Date.now();
  const fanEmail = `fixtures-fan-${suffix}@example.com`;
  const adminEmail = `fixtures-admin-${suffix}@example.com`;

  beforeAll(async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL!,
      JWT_SECRET: 'test-fixtures-jwt-secret-key-at-least-32-chars',
      SIMULATOR_ENABLED: 'false',
    });
    pool = createDbPool(env.DATABASE_URL!);
    await runMigrations(pool);
    await ensureDefaultFixturesSeeded(pool);
    app = await buildApp({
      env,
      pool,
      bus: createLocalBus(),
      disableStatic: true,
    });
    await app.ready();

    const fanRes = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { name: 'Fixtures Fan', email: fanEmail, password: 'Password123!' },
    });
    expect(fanRes.statusCode).toBe(201);
    fanToken = fanRes.json<{ token: string }>().token;

    const hash = await hashPassword('AdminPass123!');
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin')`,
      ['Fixtures Admin', adminEmail, hash],
    );
    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: adminEmail, password: 'AdminPass123!' },
    });
    expect(adminRes.statusCode).toBe(200);
    adminToken = adminRes.json<{ token: string }>().token;
  });

  afterAll(async () => {
    if (createdFixtureId) {
      await pool.query('DELETE FROM fixtures WHERE id = $1', [createdFixtureId]).catch(() => undefined);
    }
    await pool.query('DELETE FROM users WHERE email = ANY($1)', [[fanEmail, adminEmail]]).catch(() => undefined);
    await app.close();
    await pool.end();
  });

  it('lists seeded completed, scheduled, and upcoming fixtures publicly', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/fixtures' });
    expect(res.statusCode).toBe(200);
    const body = res.json<{
      fixtures: Array<{ status: string; source: string }>;
      counts: { all: number; scheduled: number; upcoming: number; completed: number };
      realApiConfigured: boolean;
    }>();
    expect(body.counts.all).toBeGreaterThanOrEqual(8);
    expect(body.counts.completed).toBeGreaterThanOrEqual(1);
    expect(body.counts.scheduled).toBeGreaterThanOrEqual(1);
    expect(body.counts.upcoming).toBeGreaterThanOrEqual(1);
    expect(body.realApiConfigured).toBe(false);

    const compRes = await app.inject({ method: 'GET', url: '/api/fixtures?status=completed' });
    expect(compRes.statusCode).toBe(200);
    const compBody = compRes.json<{ fixtures: Array<{ status: string }> }>();
    expect(compBody.fixtures.length).toBeGreaterThanOrEqual(1);
    expect(compBody.fixtures.every((f) => f.status === 'completed')).toBe(true);
  });

  it('enforces admin-only RBAC on create, update, delete, and sync', async () => {
    const payload = {
      seriesName: 'Test Cup 2026',
      title: 'Final · Showdown',
      matchType: 'T20',
      status: 'scheduled',
      homeTeamId: 'IND',
      homeTeamName: 'India',
      awayTeamId: 'SL',
      awayTeamName: 'Sri Lanka',
      venue: 'MCA Stadium, Pune',
      startTime: new Date(Date.now() + 86_400_000).toISOString(),
    };

    // Guest -> 401
    expect((await app.inject({ method: 'POST', url: '/api/fixtures', payload })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/fixtures/sync', payload: {} })).statusCode).toBe(401);

    // Fan -> 403
    expect(
      (await app.inject({ method: 'POST', url: '/api/fixtures', payload, headers: { authorization: `Bearer ${fanToken}` } })).statusCode,
    ).toBe(403);
    expect(
      (await app.inject({ method: 'POST', url: '/api/fixtures/sync', payload: {}, headers: { authorization: `Bearer ${fanToken}` } })).statusCode,
    ).toBe(403);

    // Admin create -> 201
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/fixtures',
      payload,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json<{ fixture: { id: string; status: string; source: string } }>().fixture;
    createdFixtureId = created.id;
    expect(created.status).toBe('scheduled');
    expect(created.source).toBe('admin');

    // Fan cannot patch or delete -> 403
    expect(
      (await app.inject({
        method: 'PATCH',
        url: `/api/fixtures/${createdFixtureId}`,
        payload: { status: 'completed' },
        headers: { authorization: `Bearer ${fanToken}` },
      })).statusCode,
    ).toBe(403);
    expect(
      (await app.inject({
        method: 'DELETE',
        url: `/api/fixtures/${createdFixtureId}`,
        headers: { authorization: `Bearer ${fanToken}` },
      })).statusCode,
    ).toBe(403);

    // Admin patch -> 200
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/fixtures/${createdFixtureId}`,
      payload: {
        status: 'completed',
        homeScore: '191/4 (20.0 ov)',
        awayScore: '175/7 (20.0 ov)',
        resultText: 'India won by 16 runs',
      },
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json<{ fixture: { status: string; resultText: string } }>().fixture.status).toBe('completed');

    // Admin sync when CRICKET_API_KEY is unset -> honest unconfigured response
    const syncRes = await app.inject({
      method: 'POST',
      url: '/api/fixtures/sync',
      payload: {},
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(syncRes.statusCode).toBe(200);
    const syncBody = syncRes.json<{ synced: boolean; configured: boolean }>();
    expect(syncBody.configured).toBe(false);
    expect(syncBody.synced).toBe(false);

    // Admin delete -> 200
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/fixtures/${createdFixtureId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    createdFixtureId = '';
  });
});
