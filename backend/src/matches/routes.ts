import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { nonNegativeIntSchema } from '@krikbuzz/shared';
import { HttpError } from '../middleware/errorHandler.js';
import { getBallsSince, getMatchSnapshot, listMatches } from './repository.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

const ballsQuerySchema = z.object({
  since: nonNegativeIntSchema.default(0),
  limit: z.coerce.number().int().min(1).max(2000).default(500),
});

export function registerMatchRoutes(app: FastifyInstance, pool: Pool | null): void {
  const ensurePool = (): Pool => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    return pool;
  };

  app.get('/api/matches', async () => {
    const matches = await listMatches(ensurePool());
    return { matches };
  });

  app.get('/api/matches/:id', async (request) => {
    const { id } = matchIdParamsSchema.parse(request.params);
    return getMatchSnapshot(ensurePool(), id);
  });

  app.get('/api/matches/:id/balls', async (request) => {
    const { id } = matchIdParamsSchema.parse(request.params);
    const { since, limit } = ballsQuerySchema.parse(request.query ?? {});
    const balls = await getBallsSince(ensurePool(), id, since, limit);
    return { balls };
  });
}
