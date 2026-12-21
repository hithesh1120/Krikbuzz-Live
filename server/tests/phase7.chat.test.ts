import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { WebSocket } from 'ws';
import type { AiAdapter } from '../src/ai/provider.js';
import { buildApp } from '../src/app.js';
import { runLocalModerationFilter } from '../src/chat/localFilter.js';
import { moderateChatMessage } from '../src/chat/moderation.js';
import { createChatRateLimiter } from '../src/chat/rateLimiter.js';
import { parseEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { createDbPool } from '../src/database/pool.js';
import { DEMO_PLAYERS, createInitialMatchState } from '../src/matches/seedData.js';
import { createRedisBus, type RealtimeBus } from '../src/realtime/redis.js';
import { createWsHub, type WsHub } from '../src/realtime/wsHub.js';

const TEST_DB_URL = process.env.DATABASE_URL;
const TEST_REDIS_URL = process.env.REDIS_URL;
const runIfInfra = TEST_DB_URL && TEST_REDIS_URL ? describe : describe.skip;

describe('chat moderation unit tests (EN / HI / TE + false-positive protection)', () => {
  it('blocks obvious abuse, transliteration, native script, and symbol/spacing evasion', () => {
    const abusiveSamples = [
      'you are a fucking idiot',
      'f*u*c*k this umpire',
      'f u c k off',
      'what a bhenchod call',
      'madarchod player',
      'lanjakodaka',
      'मादरचोद',
      'రండి',
      'I will kill you after the match',
    ];
    for (const sample of abusiveSamples) {
      expect(runLocalModerationFilter(sample).allowed, `expected blocked: ${sample}`).toBe(false);
    }
  });

  it('allows normal cricket banter without over-blocking', () => {
    const safeSamples = [
      'What a shocking shot!',
      'Killer yorker right into the blockhole!',
      'What an assault on the bowler this over!',
      'Classic cover drive through the gap',
      'Pass the strike to the captain',
      'Mass batting performance by Deccan Blaze',
      'Super over! అద్భుతమైన సిక్స్!',
      'शानदार छक्का भाई!',
    ];
    for (const sample of safeSamples) {
      expect(runLocalModerationFilter(sample).allowed, `expected allowed: ${sample}`).toBe(true);
    }
  });

  it('uses honest fallback label when AI provider fails or is absent', async () => {
    const noAi = await moderateChatMessage('Great cover drive!', null);
    expect(noAi.allowed).toBe(true);
    expect(noAi.source).toBe('fallback');

    const failingAi: AiAdapter = {
      isAvailable: () => true,
      async generate() {
        throw new Error('timeout');
      },
      getStatus: () => ({
        enabled: true,
        provider: 'gemini',
        model: 'test',
        callsToday: 1,
        dailyLimit: 100,
        circuitOpen: false,
      }),
    };
    const degraded = await moderateChatMessage('What a cracking four!', failingAi);
    expect(degraded.allowed).toBe(true);
    expect(degraded.source).toBe('fallback');
  });
});

runIfInfra('Phase 7 integration: chat persistence, WS broadcast, 422 moderation, and Redis 429 rate limit', () => {
  let pool: Pool;
  let bus: RealtimeBus;
  let app: FastifyInstance;
  let wsHub: WsHub;
  let wsBaseUrl = '';
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const matchId = `chat-test-${suffix}`;
  const fanEmail = `p7fan-${suffix}@example.com`;
  let fanToken = '';
  let fanId = '';

  beforeAll(async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB_URL,
      REDIS_URL: TEST_REDIS_URL,
      JWT_SECRET: 'phase7-test-secret-at-least-32-chars-long',
      SIMULATOR_ENABLED: 'false',
    });

    pool = createDbPool(TEST_DB_URL!);
    bus = createRedisBus(TEST_REDIS_URL!);
    await runMigrations(pool);

    const initialState = createInitialMatchState(
      DEMO_PLAYERS.map((p) => ({ ...p, id: `${matchId}_${p.id}` })),
      'DCB',
    );
    await pool.query(
      `INSERT INTO matches (
         id, title, home_team_id, home_team_name, away_team_id, away_team_name,
         status, is_simulated, max_overs, current_cycle, current_innings, next_seq, state_json
       )
       VALUES ($1, 'Chat Test Match', 'DCB', 'Deccan Blaze', 'MRM', 'Marina Mariners',
               'live', TRUE, 5, 1, 1, 1, $2::jsonb)`,
      [matchId, JSON.stringify(initialState)],
    );
    for (const p of DEMO_PLAYERS) {
      await pool.query(
        `INSERT INTO players (id, match_id, team_id, display_name, role, batting_order, is_captain)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [`${matchId}_${p.id}`, matchId, p.teamId, p.displayName, p.role, p.battingOrder, p.isCaptain],
      );
    }

    app = await buildApp({ env, pool, bus, ai: null });
    wsHub = createWsHub(pool, bus, 'chat-api-1');
    wsHub.attach(app.server);
    const addr = await app.listen({ port: 0, host: '127.0.0.1' });
    wsBaseUrl = addr.replace('http://', 'ws://');

    const signup = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: fanEmail, password: 'password123', name: 'Chat Fan' },
    });
    fanToken = signup.json().token;
    fanId = signup.json().user.id;
  });

  afterAll(async () => {
    const redis = bus.getCommandClient();
    if (redis) {
      await redis.del(`krikbuzz:rl:chat:${fanId}`).catch(() => undefined);
    }
    await wsHub.close();
    await app.close();
    await bus.close();
    await pool.query('DELETE FROM matches WHERE id = $1', [matchId]);
    await pool.query('DELETE FROM users WHERE email = $1', [fanEmail]);
    await pool.end();
  });

  it('enforces atomic sliding-window limit across two limiter instances sharing Redis', async () => {
    const sharedUser = `rl-shared-${suffix}`;
    const redis = bus.getCommandClient()!;
    const limiterA = createChatRateLimiter(redis);
    const limiterB = createChatRateLimiter(redis);

    const results = [
      await limiterA.check(sharedUser),
      await limiterB.check(sharedUser),
      await limiterA.check(sharedUser),
      await limiterB.check(sharedUser),
      await limiterA.check(sharedUser),
      await limiterB.check(sharedUser), // 6th must be blocked
    ];
    await redis.del(`krikbuzz:rl:chat:${sharedUser}`);

    expect(results.slice(0, 5).every((r) => r.allowed)).toBe(true);
    expect(results[5]?.allowed).toBe(false);
    expect(results[5]?.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it('rejects abusive message with 422 without persisting or broadcasting', async () => {
    const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=${matchId}`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    const receivedChat: string[] = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; message?: { text: string } };
      if (msg.type === 'chat' && msg.message) receivedChat.push(msg.message.text);
    });

    await new Promise((r) => setTimeout(r, 120));

    const badRes = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/chat`,
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'f*u*c*k this match' },
    });
    expect(badRes.statusCode).toBe(422);

    const okRes = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/chat`,
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'What a shocking shot!' },
    });
    expect(okRes.statusCode).toBe(201);
    expect(okRes.json().message.moderationSource).toBe('fallback');

    await new Promise((r) => setTimeout(r, 180));
    ws.close();

    // Only the accepted message reached WS and DB
    expect(receivedChat).toEqual(['What a shocking shot!']);

    const hist = await app.inject({ method: 'GET', url: `/api/matches/${matchId}/chat?limit=50` });
    expect(hist.statusCode).toBe(200);
    expect(hist.json().messages).toHaveLength(1);
    expect(hist.json().messages[0].text).toBe('What a shocking shot!');
  });

  it('returns HTTP 429 with Retry-After on the 6th chat message within 10 seconds', async () => {
    // 2 messages already counted above (badRes + okRes). Send 3 more -> 201, then 6th -> 429!
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/chat`,
        headers: { authorization: `Bearer ${fanToken}` },
        payload: { text: `Cheer ${i + 1}!` },
      });
      codes.push(r.statusCode);
    }
    expect(codes).toEqual([201, 201, 201]);

    const sixth = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/chat`,
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'Too fast!' },
    });
    expect(sixth.statusCode).toBe(429);
    expect(Number(sixth.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });
});
