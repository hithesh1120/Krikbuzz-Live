import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { loginSchema, signupSchema } from '@krikbuzz/shared';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { signAuthToken } from './jwt.js';
import { AUTH_COOKIE_NAME, createAuthGuards } from './middleware.js';
import { getUserById, loginUser, signupUser } from './service.js';

function setSessionCookie(reply: FastifyReply, token: string, env: AppEnv): void {
  reply.setCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function registerAuthRoutes(app: FastifyInstance, pool: Pool | null, env: AppEnv): void {
  const { requireAuth } = createAuthGuards(env);

  const ensurePool = (): Pool => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    return pool;
  };

  app.post('/api/auth/signup', {
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const body = signupSchema.parse(request.body ?? {});
    const user = await signupUser(ensurePool(), body);
    const token = signAuthToken(user, env.JWT_SECRET, env.JWT_EXPIRES_IN);
    setSessionCookie(reply, token, env);
    return reply.code(201).send({ token, user });
  });

  app.post('/api/auth/login', {
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const body = loginSchema.parse(request.body ?? {});
    const user = await loginUser(ensurePool(), body);
    const token = signAuthToken(user, env.JWT_SECRET, env.JWT_EXPIRES_IN);
    setSessionCookie(reply, token, env);
    return reply.code(200).send({ token, user });
  });

  app.get('/api/auth/me', { preHandler: [requireAuth] }, async (request) => {
    const authUser = request.authUser;
    if (!authUser) {
      throw new HttpError(401, 'Authentication required', 'AUTH_REQUIRED');
    }
    const dbUser = await getUserById(ensurePool(), authUser.id);
    if (!dbUser) {
      throw new HttpError(401, 'Account not found', 'INVALID_TOKEN');
    }
    return { user: dbUser };
  });

  app.post('/api/auth/logout', async (_request, reply) => {
    reply.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    return reply.code(200).send({ ok: true });
  });
}
