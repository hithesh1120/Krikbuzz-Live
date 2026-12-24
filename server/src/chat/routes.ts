import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { chatMessageSchema } from '@krikbuzz/shared';
import type { AiAdapter } from '../ai/provider.js';
import { createAuthGuards } from '../auth/middleware.js';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { createChatRateLimiter } from './rateLimiter.js';
import {
  clearMatchChat,
  deleteChatMessage,
  getRecentChatMessages,
  postChatMessage,
} from './service.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

const chatMessageParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
  messageId: z.string().uuid(),
});

const chatHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function registerChatRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  bus: RealtimeBus,
  env: AppEnv,
  ai: AiAdapter | null,
): void {
  const { requireAuth, requireAdmin } = createAuthGuards(env);
  const rateLimiter = createChatRateLimiter(bus.getCommandClient(), {
    maxMessages: 5,
    windowMs: 10_000,
  });

  const ensurePool = (): Pool => {
    if (!pool) {
      throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
    }
    return pool;
  };

  app.get('/api/matches/:id/chat', async (request) => {
    const { id } = matchIdParamsSchema.parse(request.params);
    const { limit } = chatHistoryQuerySchema.parse(request.query ?? {});
    const messages = await getRecentChatMessages(ensurePool(), id, limit);
    return { messages };
  });

  app.post(
    '/api/matches/:id/chat',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = matchIdParamsSchema.parse(request.params);
      const { text } = chatMessageSchema.parse(request.body ?? {});
      const user = request.authUser!;

      const result = await postChatMessage(ensurePool(), bus, rateLimiter, ai, {
        matchId: id,
        userId: user.id,
        userName: user.name,
        text,
      });

      if ('rateLimited' in result && result.rateLimited) {
        return reply
          .header('Retry-After', String(result.retryAfterSeconds))
          .code(429)
          .send({
            error: `Slow down! Max 5 messages per 10 seconds. Try again in ${result.retryAfterSeconds}s.`,
            code: 'RATE_LIMITED',
            retryAfterSeconds: result.retryAfterSeconds,
          });
      }

      return reply.code(201).send({ message: result.message });
    },
  );

  app.delete(
    '/api/matches/:id/chat/:messageId',
    { preHandler: [requireAdmin] },
    async (request) => {
      const { id, messageId } = chatMessageParamsSchema.parse(request.params);
      const deleted = await deleteChatMessage(ensurePool(), bus, id, messageId);
      return { deleted: true, messageId: deleted.messageId };
    },
  );

  app.delete(
    '/api/matches/:id/chat',
    { preHandler: [requireAdmin] },
    async (request) => {
      const { id } = matchIdParamsSchema.parse(request.params);
      const result = await clearMatchChat(ensurePool(), bus, id);
      return { cleared: true, deletedCount: result.deletedCount };
    },
  );
}
