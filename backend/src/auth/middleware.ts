import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PublicUser } from '@krikbuzz/shared';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { verifyAuthToken } from './jwt.js';

export const AUTH_COOKIE_NAME = 'kb_session';

declare module 'fastify' {
  interface FastifyRequest {
    authUser: PublicUser | null;
  }
}

function extractToken(request: FastifyRequest, env: AppEnv): { token: string | null; viaCookie: boolean } {
  const authHeader = request.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    return { token: token || null, viaCookie: false };
  }

  const cookieToken = request.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    // Guard cookie-authenticated state-changing requests against CSRF using Origin check
    const isMutating = request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS';
    if (isMutating) {
      const origin = request.headers.origin;
      if (origin && !env.allowedOriginsList.includes(origin)) {
        const isLocalDev =
          env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        if (!isLocalDev) {
          throw new HttpError(403, 'Invalid request origin', 'CSRF_ORIGIN_REJECTED');
        }
      }
    }
    return { token: cookieToken.trim(), viaCookie: true };
  }

  return { token: null, viaCookie: false };
}

export function createAuthGuards(env: AppEnv) {
  const optionalAuth = async (request: FastifyRequest): Promise<void> => {
    const { token } = extractToken(request, env);
    if (!token) {
      request.authUser = null;
      return;
    }
    request.authUser = verifyAuthToken(token, env.JWT_SECRET);
  };

  const requireAuth = async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    const { token } = extractToken(request, env);
    if (!token) {
      throw new HttpError(401, 'Authentication required', 'AUTH_REQUIRED');
    }
    const user = verifyAuthToken(token, env.JWT_SECRET);
    if (!user) {
      throw new HttpError(401, 'Invalid or expired authentication token', 'INVALID_TOKEN');
    }
    request.authUser = user;
  };

  const requireAdmin = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireAuth(request, reply);
    if (request.authUser?.role !== 'admin') {
      throw new HttpError(403, 'Administrator access required', 'FORBIDDEN');
    }
  };

  return { optionalAuth, requireAuth, requireAdmin };
}
