import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { buildApp } from '../src/app.js';
import { seedAdminIfConfigured } from '../src/auth/service.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { DEMO_PLAYERS, createInitialMatchState } from '../src/matches/seedData.js';
import { getBallsSince } from '../src/matches/repository.js';
import { createLocalBus, createRedisBus, type RealtimeBus } from '../src/realtime/redis.js';
import { createLeaderLease } from '../src/simulator/leaderLock.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const TEST_REDIS_URL = process.env.REDIS_URL;

const runIfDb = TEST_DB_URL ? describe : describe.skip;
const runIfRedis = TEST_REDIS_URL ? describe : describe.skip;

runIfRedis('Redis distributed leader lease', () => {
  let bus: RealtimeBus;

  beforeAll(() => {
    bus = createRedisBus(TEST_REDIS_URL!);
  });

  afterAll(async () => {
    await bus.close();
  });

  it('allows only one competing instance to acquire the lease and protects against stale release', async () => {
    const key = `krikbuzz:test:lease:${Date.now()}`;
    const redis = bus.getCommandClient()!;

    const leaderA = createLeaderLease(redis, key, 2000, 'token-A');
    const leaderB = createLeaderLease(redis, key, 2000, 'token-B');

    const [aWon, bWon] = await Promise.all([leaderA.acquire(), leaderB.acquire()]);
    expect(Number(aWon) + Number(bWon)).toBe(1);

    const winner = aWon ? leaderA : leaderB;
    const loser = aWon ? leaderB : leaderA;

    // Loser cannot renew or release winner's lease
    expect(await loser.renew()).toBe(false);
    await loser.release();
    expect(await winner.isHeld()).toBe(true);

    // Winner can renew and release
    expect(await winner.renew()).toBe(true);
    await winner.release();

    // After release, loser can acquire cleanly
    expect(await loser.acquire()).toBe(true);
    await loser.release();
  });

  it('supports failover after lease TTL expires', async () => {
    const key = `krikbuzz:test:ttl:${Date.now()}`;
    const redis = bus.getCommandClient()!;

    const first = createLeaderLease(redis, key, 250, 'token-1');
    const second = createLeaderLease(redis, key, 2000, 'token-2');

    expect(await first.acquire()).toBe(true);
    expect(await second.acquire()).toBe(false);

    await new Promise((r) => setTimeout(r, 350));
    expect(await second.acquire()).toBe(true);
    expect(await first.renew()).toBe(false);
    await second.release();
  });
});

runIfDb('Phase 4 integration: admin simulate, monotonic seq, and cycle rollover', () => {
  let pool: Pool;
  let app: FastifyInstance;
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const testMatchId = `sim-test-${suffix}`;
  const fanEmail = `p4fan-${suffix}@example.com`;
  const adminEmail = `p4admin-${suffix}@example.com`;
  const adminPassword = `P4Admin-${suffix}!`;
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      JWT_SECRET: 'phase4-integration-secret-at-least-32-chars',
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: adminPassword,
      SIMULATOR_ENABLED: 'false',
    });

    pool = createDbPool(env.DATABASE_URL!);
    await runMigrations(pool);
    await seedAdminIfConfigured(pool, env);

    // Seed an isolated 1-over test match so we can deterministically verify innings + cycle rollover
    const initialState = createInitialMatchState(
      DEMO_PLAYERS.map((p) => ({ ...p, id: `${testMatchId}_${p.id}` })),
      'DCB',
    );
    await pool.query(
      `INSERT INTO matches (
         id, title, home_team_id, home_team_name, away_team_id, away_team_name,
         status, is_simulated, max_overs, current_cycle, current_innings, next_seq, state_json
       )
       VALUES ($1, 'Phase 4 Test Match', 'DCB', 'Deccan Blaze', 'MRM', 'Marina Mariners',
               'live', TRUE, 1, 1, 1, 1, $2::jsonb)`,
      [testMatchId, JSON.stringify(initialState)],
    );
    for (const p of DEMO_PLAYERS) {
      await pool.query(
        `INSERT INTO players (id, match_id, team_id, display_name, role, batting_order, is_captain)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [`${testMatchId}_${p.id}`, testMatchId, p.teamId, p.displayName, p.role, p.battingOrder, p.isCaptain],
      );
    }

    app = await buildApp({ env, pool, bus: createLocalBus() });
    await app.ready();

    const fanRes = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: fanEmail, password: 'password123', name: 'P4 Fan' },
    });
    fanToken = fanRes.json().token;

    const adminRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: adminEmail, password: adminPassword },
    });
    adminToken = adminRes.json().token;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM matches WHERE id = $1', [testMatchId]);
    await pool.query('DELETE FROM users WHERE email IN ($1, $2)', [fanEmail, adminEmail]);
    await app.close();
    await pool.end();
  });

  it('rejects unauthenticated simulate with 401 and fan with 403', async () => {
    const unauth = await app.inject({ method: 'POST', url: `/api/matches/${testMatchId}/simulate` });
    expect(unauth.statusCode).toBe(401);

    const fan = await app.inject({
      method: 'POST',
      url: `/api/matches/${testMatchId}/simulate`,
      headers: { authorization: `Bearer ${fanToken}` },
    });
    expect(fan.statusCode).toBe(403);
  });

  it('bowls empty-body admin simulate deliveries across innings 1, innings 2, and cycle rollover with monotonic seq', async () => {
    const seqs: number[] = [];

    // 6 legal balls complete innings 1 (1-over match)
    let sawInnings1Summary = false;
    for (let i = 0; i < 6; i++) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/matches/${testMatchId}/simulate`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { runsOffBat: 1, extraType: null, isWicket: false },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.type).toBe('ball');
      seqs.push(body.seq);
      if (body.inningsSummary) {
        sawInnings1Summary = true;
        expect(body.inningsSummary.highlights).toHaveLength(3);
      }
    }
    expect(sawInnings1Summary).toBe(true);

    // 6 legal balls complete innings 2 → cycle rolls from 1 to 2 while seq keeps climbing!
    let sawRollover = false;
    for (let i = 0; i < 6; i++) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/matches/${testMatchId}/simulate`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { runsOffBat: 0, extraType: null, isWicket: false },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      seqs.push(body.seq);
      if (body.cycleRolledOver) {
        sawRollover = true;
      }
    }
    expect(sawRollover).toBe(true);

    // Bowl 1 ball into cycle 2 with empty body (exact mandatory contract!)
    const cycle2Ball = await app.inject({
      method: 'POST',
      url: `/api/matches/${testMatchId}/simulate`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(cycle2Ball.statusCode).toBe(200);
    seqs.push(cycle2Ball.json().seq);
    expect(cycle2Ball.json().ball.cycleNumber).toBe(2);

    // Strictly ascending 1..13 with zero gaps or resets
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);

    // Replay since=0 MUST return balls across BOTH cycles 1 and 2
    const allBalls = await getBallsSince(pool, testMatchId, 0);
    expect(allBalls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(new Set(allBalls.map((b) => b.cycleNumber))).toEqual(new Set([1, 2]));
  });
});
