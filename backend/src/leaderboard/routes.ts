import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { matchExists } from '../matches/repository.js';
import { HttpError } from '../middleware/errorHandler.js';
import { getLeaderboard } from './service.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export function registerLeaderboardRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  env: AppEnv,
): void {
  const { optionalAuth } = createAuthGuards(env);

  app.get('/api/matches/:id/leaderboard', { preHandler: [optionalAuth] }, async (request) => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    const { id } = matchIdParamsSchema.parse(request.params);
    const exists = await matchExists(pool, id);
    if (!exists) {
      throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }
    return getLeaderboard(pool, id, request.authUser?.id ?? null);
  });
}
