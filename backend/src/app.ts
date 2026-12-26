import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import type { Pool } from 'pg';
import type { HealthResponse } from '@krikbuzz/shared';
import type { AiAdapter } from './ai/provider.js';
import { registerAiRoutes } from './ai/routes.js';
import { registerAuthRoutes } from './auth/routes.js';
import { registerChatRoutes } from './chat/routes.js';
import type { AppEnv } from './config/env.js';
import { buildLoggerOptions } from './config/logger.js';
import { registerFixtureRoutes } from './fixtures/routes.js';
import { registerLeaderboardRoutes } from './leaderboard/routes.js';
import { registerMatchRoutes } from './matches/routes.js';
import { registerErrorHandler } from './middleware/errorHandler.js';
import { registerPredictionRoutes } from './predictions/routes.js';
import { registerPushRoutes } from './push/routes.js';
import type { RealtimeBus } from './realtime/redis.js';
import type { DeliveryHooks } from './simulator/deliveryService.js';
import { registerSimulatorRoutes } from './simulator/routes.js';
import type { SimulatorController } from './simulator/runner.js';

export interface AppDependencies {
  env: AppEnv;
  pool: Pool | null;
  bus: RealtimeBus;
  staticDir?: string;
  disableStatic?: boolean;
  deliveryHooks?: DeliveryHooks;
  ai?: AiAdapter | null;
  simulator?: SimulatorController | null;
}

function defaultWebDistDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentDir, '../../frontend/dist');
}

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const { env } = deps;

  const app = Fastify({
    logger: buildLoggerOptions(env),
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 256 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'"],
        connectSrc: ["'self'", 'ws:', 'wss:', ...env.allowedOriginsList],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (env.allowedOriginsList.includes(origin)) return cb(null, true);
      if (env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      return cb(new Error('CORS origin not allowed'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(cookie);

  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    allowList: (req) => req.url === '/api/health',
  });

  registerErrorHandler(app);

  // Mandatory health endpoint — exact contract { "status": "ok" }
  app.get('/api/health', async (): Promise<HealthResponse> => {
    return { status: 'ok' };
  });

  registerAuthRoutes(app, deps.pool, env);
  registerMatchRoutes(app, deps.pool);
  registerFixtureRoutes(app, deps.pool, env);
  registerPredictionRoutes(app, deps.pool, env);
  registerLeaderboardRoutes(app, deps.pool, env);
  registerChatRoutes(app, deps.pool, deps.bus, env, deps.ai ?? null);
  registerAiRoutes(app, deps.pool, deps.ai ?? null);
  registerPushRoutes(app, env);
  registerSimulatorRoutes(app, deps.pool, deps.bus, env, deps.deliveryHooks, deps.simulator ?? null);

  // Serve built React SPA on the same origin when available (disabled on Vercel where Edge CDN serves static files)
  if (!deps.disableStatic) {
    const staticRoot = deps.staticDir ?? defaultWebDistDir();
    if (existsSync(staticRoot)) {
      await app.register(fastifyStatic, {
        root: staticRoot,
        prefix: '/',
        wildcard: false,
      });

      app.get('/*', async (request, reply) => {
        if (request.url.startsWith('/api/') || request.url.startsWith('/ws')) {
          return reply.code(404).send({ error: 'Not found' });
        }
        return reply.sendFile('index.html');
      });
    }
  }

  return app;
}
