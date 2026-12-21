import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { bowlDelivery, type DeliveryHooks } from './deliveryService.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

const optionalDeliverySchema = z
  .object({
    runsOffBat: z.number().int().min(0).max(6).default(0),
    extraType: z.enum(['WD', 'NB', 'B', 'LB']).nullable().default(null),
    extraRuns: z.number().int().min(1).max(5).optional(),
    isWicket: z.boolean().default(false),
    wicketType: z
      .enum(['bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket'])
      .nullable()
      .optional(),
    dismissedSide: z.enum(['striker', 'non_striker']).optional(),
  })
  .optional();

export function registerSimulatorRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  bus: RealtimeBus,
  env: AppEnv,
  hooks: DeliveryHooks = {},
): void {
  const { requireAdmin } = createAuthGuards(env);

  app.post('/api/matches/:id/simulate', { preHandler: [requireAdmin] }, async (request, reply) => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }

    const { id } = matchIdParamsSchema.parse(request.params);
    const hasBody =
      request.body !== undefined &&
      request.body !== null &&
      typeof request.body === 'object' &&
      Object.keys(request.body as Record<string, unknown>).length > 0;

    const delivery = hasBody ? optionalDeliverySchema.parse(request.body) : undefined;
    const result = await bowlDelivery(pool, bus, id, { delivery, hooks });

    return reply.code(200).send({
      type: 'ball',
      seq: result.ball.seq,
      ball: result.ball,
      scoreSnapshot: result.scoreSnapshot,
      cycleRolledOver: result.cycleRolledOver,
      inningsSummary: result.inningsSummary,
    });
  });
}
