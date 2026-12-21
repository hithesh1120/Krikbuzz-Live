import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('env validation', () => {
  it('parses defaults in development', () => {
    const env = parseEnv({ NODE_ENV: 'development' });
    expect(env.PORT).toBe(3000);
    expect(env.DEMO_MAX_OVERS).toBe(5);
    expect(env.BALL_INTERVAL_MS).toBe(2500);
    expect(env.SIMULATOR_ENABLED).toBe(true);
    expect(env.AI_PROVIDER).toBe('gemini');
    expect(env.allowedOriginsList).toEqual(['http://localhost:5173', 'http://localhost:3000']);
  });

  it('rejects production without DATABASE_URL', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'a-very-strong-secret-string-that-is-over-32-chars',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects production with short or default JWT_SECRET', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        JWT_SECRET: 'short-secret-1234',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('accepts valid production configuration', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_SECRET: 'this-is-a-secure-production-secret-key-over-32',
      BALL_INTERVAL_MS: '2000',
    });
    expect(env.NODE_ENV).toBe('production');
    expect(env.BALL_INTERVAL_MS).toBe(2000);
  });

  it('rejects out-of-range PORT', () => {
    expect(() => parseEnv({ PORT: '99999' })).toThrow(/PORT/);
  });
});
