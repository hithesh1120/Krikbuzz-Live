import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { predictionSchema } from '@krikbuzz/shared';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { getPredictionState, submitPrediction } from './service.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export function registerPredictionRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  env: AppEnv,
): void {
  const { requireAuth, optionalAuth } = createAuthGuards(env);

  const ensurePool = (): Pool => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    return pool;
  };

  app.post(
    '/api/matches/:id/predictions',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = matchIdParamsSchema.parse(request.params);
      const body = predictionSchema.parse(request.body ?? {});
      const user = request.authUser!;

      const prediction = await submitPrediction(ensurePool(), {
        userId: user.id,
        matchId: id,
        innings: body.innings as 1 | 2,
        over: body.over,
        bucket: body.bucket,
      });

      return reply.code(201).send({ prediction });
    },
  );

  app.get(
    '/api/matches/:id/predictions/state',
    { preHandler: [optionalAuth] },
    async (request) => {
      const { id } = matchIdParamsSchema.parse(request.params);
      return getPredictionState(ensurePool(), id, request.authUser?.id ?? null);
    },
  );

  app.get(
    '/api/matches/:id/predictions/me',
    { preHandler: [requireAuth] },
    async (request) => {
      const { id } = matchIdParamsSchema.parse(request.params);
      return getPredictionState(ensurePool(), id, request.authUser!.id);
    },
  );
}
