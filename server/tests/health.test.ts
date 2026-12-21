import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { createLocalBus } from '../src/realtime/redis.js';

describe('GET /api/health', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const env = parseEnv({ NODE_ENV: 'test' });
    app = await buildApp({ env, pool: null, bus: createLocalBus() });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns exact contract { status: "ok" } with HTTP 200', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('returns 404 JSON for unknown /api routes', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/does-not-exist',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'Not found' });
  });

  it('sets security headers', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeTruthy();
  });
});
