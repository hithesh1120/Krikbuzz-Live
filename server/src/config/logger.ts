import type { FastifyServerOptions } from 'fastify';
import type { AppEnv } from './env.js';

export function buildLoggerOptions(env: AppEnv): FastifyServerOptions['logger'] {
  if (env.NODE_ENV === 'test') {
    return false;
  }

  return {
    level: env.LOG_LEVEL,
    base: {
      instanceId: env.INSTANCE_ID,
      env: env.NODE_ENV,
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.passwordHash',
        '*.password_hash',
        '*.token',
        '*.JWT_SECRET',
        '*.GEMINI_API_KEY',
        '*.GROQ_API_KEY',
        '*.DATABASE_URL',
        '*.REDIS_URL',
      ],
      censor: '[REDACTED]',
    },
  };
}
