import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { DEMO_PLAYERS, createInitialMatchState } from '../src/matches/seedData.js';
import {
  scoreCompletedOver,
  voidUncompletedPredictionsForInnings,
} from '../src/predictions/service.js';
import { createLocalBus, type RealtimeBus } from '../src/realtime/redis.js';
import { bowlDelivery } from '../src/simulator/deliveryService.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const runIfDb = TEST_DB_URL ? describe : describe.skip;

runIfDb('Phase 6: predictions locking, concurrency, idempotency, voiding, and leaderboard', () => {
  let pool: Pool;
  let bus: RealtimeBus;
  let app: FastifyInstance;
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const matchId = `pred-test-${suffix}`;
  const fan1Email = `p6f1-${suffix}@example.com`;
  const fan2Email = `p6f2-${suffix}@example.com`;
  const fan3Email = `p6f3-${suffix}@example.com`;
  let fan1Token = '';
  let fan2Token = '';
  let fan3Token = '';

  beforeAll(async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      JWT_SECRET: 'phase6-test-secret-at-least-32-chars-long',
      SIMULATOR_ENABLED: 'false',
    });

    pool = createDbPool(TEST_DB_URL!);
    bus = createLocalBus();
    await runMigrations(pool);

    // 2-over match for testing over 1, over 2 (final over of innings 1 -> opens innings 2 over 1), and voiding
    const initialState = createInitialMatchState(
      DEMO_PLAYERS.map((p) => ({ ...p, id: `${matchId}_${p.id}` })),
      'DCB',
    );
    await pool.query(
      `INSERT INTO matches (
         id, title, home_team_id, home_team_name, away_team_id, away_team_name,
         status, is_simulated, max_overs, current_cycle, current_innings, next_seq, state_json
       )
       VALUES ($1, 'Prediction Test Match', 'DCB', 'Deccan Blaze', 'MRM', 'Marina Mariners',
               'live', TRUE, 2, 1, 1, 1, $2::jsonb)`,
      [matchId, JSON.stringify(initialState)],
    );
    for (const p of DEMO_PLAYERS) {
      await pool.query(
        `INSERT INTO players (id, match_id, team_id, display_name, role, batting_order, is_captain)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [`${matchId}_${p.id}`, matchId, p.teamId, p.displayName, p.role, p.battingOrder, p.isCaptain],
      );
    }

    app = await buildApp({ env, pool, bus });
    await app.ready();

    const s1 = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: fan1Email, password: 'password123', name: 'Alpha Fan' },
    });
    const s2 = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: fan2Email, password: 'password123', name: 'Beta Fan' },
    });
    const s3 = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: fan3Email, password: 'password123', name: 'Gamma Fan' },
    });
    fan1Token = s1.json().token;
    fan2Token = s2.json().token;
    fan3Token = s3.json().token;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await pool.query('DELETE FROM users WHERE email IN ($1, $2, $3)', [
      fan1Email,
      fan2Email,
      fan3Email,
    ]);
    await app.close();
    await bus.close();
    await pool.end();
  });

  it('rejects unauthenticated (401) and invalid bucket/over (400)', async () => {
    const unauth = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/predictions`,
      payload: { innings: 1, over: 1, bucket: '6-10' },
    });
    expect(unauth.statusCode).toBe(401);

    const badBucket = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/predictions`,
      headers: { authorization: `Bearer ${fan1Token}` },
      payload: { innings: 1, over: 1, bucket: '99+' },
    });
    expect(badBucket.statusCode).toBe(400);

    const badOver = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/predictions`,
      headers: { authorization: `Bearer ${fan1Token}` },
      payload: { innings: 1, over: 9, bucket: '6-10' },
    });
    expect(badOver.statusCode).toBe(400);
  });

  it('serializes two concurrent identical predictions -> exactly one 201 and one 409', async () => {
    const [r1, r2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/predictions`,
        headers: { authorization: `Bearer ${fan1Token}` },
        payload: { innings: 1, over: 1, bucket: '6-10' },
      }),
      app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/predictions`,
        headers: { authorization: `Bearer ${fan1Token}` },
        payload: { innings: 1, over: 1, bucket: '6-10' },
      }),
    ]);
    const codes = [r1.statusCode, r2.statusCode].sort();
    expect(codes).toEqual([201, 409]);

    // Also predict for fan2 (exact miss: 11+) and fan3 (adjacent: 0-5)
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/matches/${matchId}/predictions`,
          headers: { authorization: `Bearer ${fan2Token}` },
          payload: { innings: 1, over: 1, bucket: '11+' },
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/api/matches/${matchId}/predictions`,
          headers: { authorization: `Bearer ${fan3Token}` },
          payload: { innings: 1, over: 1, bucket: '0-5' },
        })
      ).statusCode,
    ).toBe(201);
  });

  it('locks the over on the FIRST delivery even if illegal (wide)', async () => {
    // Wide ball starts innings 1, over 1
    await bowlDelivery(pool, bus, matchId, {
      delivery: { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false },
    });

    const locked = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/predictions`,
      headers: { authorization: `Bearer ${fan2Token}` },
      payload: { innings: 1, over: 1, bucket: '6-10' },
    });
    expect(locked.statusCode).toBe(409);
  });

  it('scores completed over (including extras) strictly once and updates leaderboard', async () => {
    // Already 1 WD (1 run). Bowl 6 legal singles (6 runs) -> total over runs = 7 (bucket 6-10)
    for (let i = 0; i < 6; i++) {
      await bowlDelivery(pool, bus, matchId, {
        delivery: { runsOffBat: 1, extraType: null, isWicket: false },
      });
    }

    const firstScore = await scoreCompletedOver(pool, bus, {
      matchId,
      cycleNumber: 1,
      innings: 1,
      overNumber: 1,
      actualRuns: 7,
    });
    expect(firstScore.scoredCount).toBe(3);

    // Calling again MUST be a complete no-op (idempotent ledger)
    const secondScore = await scoreCompletedOver(pool, bus, {
      matchId,
      cycleNumber: 1,
      innings: 1,
      overNumber: 1,
      actualRuns: 7,
    });
    expect(secondScore.scoredCount).toBe(0);

    const lbRes = await app.inject({
      method: 'GET',
      url: `/api/matches/${matchId}/leaderboard`,
      headers: { authorization: `Bearer ${fan3Token}` },
    });
    expect(lbRes.statusCode).toBe(200);
    const lb = lbRes.json();
    expect(lb.entries).toHaveLength(3);
    expect(lb.entries[0].name).toBe('Alpha Fan');
    expect(lb.entries[0].totalPoints).toBe(10); // exact 6-10
    expect(lb.entries[0].exactHits).toBe(1);
    // Both '11+' (Beta Fan) and '0-5' (Gamma Fan) are adjacent to '6-10' -> 3 pts each, tie-break by name ASC
    expect(lb.entries[1].name).toBe('Beta Fan');
    expect(lb.entries[1].totalPoints).toBe(3);
    expect(lb.entries[1].closeHits).toBe(1);
    expect(lb.entries[2].name).toBe('Gamma Fan');
    expect(lb.entries[2].totalPoints).toBe(3);
    expect(lb.entries[2].closeHits).toBe(1);
    expect(lb.currentUser.rank).toBe(3);
  });

  it('races prediction submission against the first ball of over 2 cleanly', async () => {
    // Innings 1 over 2 is currently open (we are at 1.0)
    const [predRes] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/predictions`,
        headers: { authorization: `Bearer ${fan1Token}` },
        payload: { innings: 1, over: 2, bucket: '0-5' },
      }),
      bowlDelivery(pool, bus, matchId, {
        delivery: { runsOffBat: 0, extraType: null, isWicket: false },
      }),
    ]);

    // Serialized strictly: either 201 (before first ball) or 409 (after first ball)
    expect([201, 409]).toContain(predRes.statusCode);
  });

  it('opens innings 2 over 1 during the final over of innings 1 and voids unfinished predictions', async () => {
    const stateRes = await app.inject({
      method: 'GET',
      url: `/api/matches/${matchId}/predictions/state`,
    });
    expect(stateRes.statusCode).toBe(200);
    expect(stateRes.json().target.innings).toBe(2);
    expect(stateRes.json().target.over).toBe(1);

    // Place prediction on innings 2 over 1
    const inn2Pred = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/predictions`,
      headers: { authorization: `Bearer ${fan2Token}` },
      payload: { innings: 2, over: 1, bucket: '6-10' },
    });
    expect(inn2Pred.statusCode).toBe(201);

    // Void uncompleted predictions for innings 2 (simulating early all-out/chase)
    const voided = await voidUncompletedPredictionsForInnings(pool, {
      matchId,
      cycleNumber: 1,
      innings: 2,
    });
    expect(voided.voidedCount).toBe(1);

    // Calling void again is a no-op
    const voidedAgain = await voidUncompletedPredictionsForInnings(pool, {
      matchId,
      cycleNumber: 1,
      innings: 2,
    });
    expect(voidedAgain.voidedCount).toBe(0);

    const meRes = await app.inject({
      method: 'GET',
      url: `/api/matches/${matchId}/predictions/me`,
      headers: { authorization: `Bearer ${fan2Token}` },
    });
    const inn2Entry = meRes.json().myPredictions.find(
      (p: { innings: number; overNumber: number }) => p.innings === 2 && p.overNumber === 1,
    );
    expect(inn2Entry.status).toBe('void');
    expect(inn2Entry.pointsAwarded).toBe(0);
  });
});
