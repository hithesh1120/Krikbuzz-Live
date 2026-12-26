import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { fetchRealCricketFixtures } from './cricketApi.js';
import {
  createFixture,
  deleteFixture,
  getFixtureById,
  listFixtures,
  updateFixture,
  upsertExternalFixtures,
} from './repository.js';

const fixtureStatusSchema = z.enum(['upcoming', 'scheduled', 'live', 'completed']);
const fixtureMatchTypeSchema = z.enum(['T5', 'T10', 'T20', 'ODI', 'TEST']);

const fixtureIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(80),
});

const listQuerySchema = z.object({
  status: z.enum(['all', 'upcoming', 'scheduled', 'live', 'completed']).default('all'),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v : null));

const isoDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Invalid date/time');

const createFixtureSchema = z.object({
  seriesName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(140),
  matchType: fixtureMatchTypeSchema.default('T20'),
  status: fixtureStatusSchema.default('upcoming'),
  homeTeamId: z.string().trim().min(2).max(5),
  homeTeamName: z.string().trim().min(2).max(80),
  awayTeamId: z.string().trim().min(2).max(5),
  awayTeamName: z.string().trim().min(2).max(80),
  venue: z.string().trim().min(2).max(140),
  startTime: isoDateString,
  homeScore: optionalText(80),
  awayScore: optionalText(80),
  resultText: optionalText(200),
  matchId: optionalText(64),
});

const updateFixtureSchema = createFixtureSchema.partial();

export function registerFixtureRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  env: AppEnv,
): void {
  const { requireAdmin } = createAuthGuards(env);
  const ensurePool = (): Pool => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    return pool;
  };

  app.get('/api/fixtures', async (request) => {
    const { status } = listQuerySchema.parse(request.query ?? {});
    const filter = status === 'all' ? undefined : status;
    const result = await listFixtures(ensurePool(), filter);
    return {
      ...result,
      realApiConfigured: Boolean(env.CRICKET_API_KEY),
    };
  });

  app.get('/api/fixtures/:id', async (request) => {
    const { id } = fixtureIdParamsSchema.parse(request.params);
    const fixture = await getFixtureById(ensurePool(), id);
    return { fixture };
  });

  app.post('/api/fixtures', { preHandler: [requireAdmin] }, async (request, reply) => {
    const payload = createFixtureSchema.parse(request.body ?? {});
    const fixture = await createFixture(ensurePool(), payload, request.authUser?.id ?? null);
    return reply.code(201).send({ fixture });
  });

  app.patch('/api/fixtures/:id', { preHandler: [requireAdmin] }, async (request) => {
    const { id } = fixtureIdParamsSchema.parse(request.params);
    const payload = updateFixtureSchema.parse(request.body ?? {});
    const fixture = await updateFixture(ensurePool(), id, payload);
    return { fixture };
  });

  app.delete('/api/fixtures/:id', { preHandler: [requireAdmin] }, async (request) => {
    const { id } = fixtureIdParamsSchema.parse(request.params);
    const deleted = await deleteFixture(ensurePool(), id);
    if (!deleted) {
      throw new HttpError(404, 'Fixture not found', 'FIXTURE_NOT_FOUND');
    }
    return { deleted: true, id };
  });

  app.post('/api/fixtures/sync', { preHandler: [requireAdmin] }, async (request, reply) => {
    if (!env.CRICKET_API_KEY) {
      return reply.code(200).send({
        synced: false,
        configured: false,
        provider: 'cricapi',
        upserted: 0,
        skipped: 0,
        lastSyncedAt: null,
        message:
          'CRICKET_API_KEY is not configured. Add a free key from cricketdata.org in .env (or Render env vars) to sync real live, upcoming, and completed matches.',
      });
    }

    try {
      const items = await fetchRealCricketFixtures(
        env.CRICKET_API_KEY,
        env.CRICKET_API_BASE_URL,
      );
      if (items.length === 0) {
        return reply.code(200).send({
          synced: true,
          configured: true,
          provider: 'cricapi',
          upserted: 0,
          skipped: 0,
          lastSyncedAt: new Date().toISOString(),
          message: 'Connected to CricketData.org, but no matches were returned right now.',
        });
      }
      const { upserted, lastSyncedAt } = await upsertExternalFixtures(ensurePool(), items);
      return reply.code(200).send({
        synced: true,
        configured: true,
        provider: 'cricapi',
        upserted,
        skipped: 0,
        lastSyncedAt,
        message: `Synced ${upserted} real match${upserted === 1 ? '' : 'es'} from CricketData.org.`,
      });
    } catch (err) {
      request.log.warn({ err }, 'Real cricket API sync failed');
      throw new HttpError(
        502,
        err instanceof Error ? `Cricket API sync failed: ${err.message}` : 'Cricket API sync failed',
        'EXTERNAL_API_ERROR',
      );
    }
  });
}
