import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { bowlDelivery, type DeliveryHooks } from './deliveryService.js';
import type { SimulatorController } from './runner.js';
import { tickMatchIfDue } from './tick.js';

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
  simulator: SimulatorController | null = null,
): void {
  const { requireAdmin } = createAuthGuards(env);

  app.get('/api/matches/:id/simulator/status', { preHandler: [requireAdmin] }, async () => {
    return {
      paused: simulator ? simulator.isPaused() : false,
      isLeader: simulator ? simulator.isLeader() : false,
      enabled: env.SIMULATOR_ENABLED,
    };
  });

  app.post('/api/matches/:id/simulator/pause', { preHandler: [requireAdmin] }, async () => {
    simulator?.pause();
    return {
      paused: simulator ? simulator.isPaused() : true,
      enabled: env.SIMULATOR_ENABLED,
    };
  });

  app.post('/api/matches/:id/simulator/resume', { preHandler: [requireAdmin] }, async () => {
    simulator?.resume();
    return {
      paused: simulator ? simulator.isPaused() : false,
      enabled: env.SIMULATOR_ENABLED,
    };
  });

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

  // Serverless / Vercel Cron compatible single-ball tick endpoint.
  // Protected by CRON_SECRET bearer header when configured, or falls back to admin auth.
  const handleCronTick = async (request: { headers: Record<string, unknown> }, reply: { code: (s: number) => { send: (b: unknown) => unknown } }) => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }

    if (env.CRON_SECRET) {
      const authHeader = String(request.headers.authorization ?? '');
      if (authHeader !== `Bearer ${env.CRON_SECRET}`) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
    } else if (simulator?.isPaused()) {
      return reply.code(200).send({ bowled: false, reason: 'paused' });
    }

    const result = await tickMatchIfDue(pool, bus, env, undefined, hooks);
    return reply.code(200).send(result);
  };

  if (env.CRON_SECRET) {
    app.get('/api/cron/tick', handleCronTick);
    app.post('/api/cron/tick', handleCronTick);
  } else {
    app.get('/api/cron/tick', { preHandler: [requireAdmin] }, handleCronTick);
    app.post('/api/cron/tick', { preHandler: [requireAdmin] }, handleCronTick);
  }
}
