import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { askQuestionSchema } from '@krikbuzz/shared';
import { HttpError } from '../middleware/errorHandler.js';
import { answerMatchQuestion } from './ask.js';
import type { AiAdapter } from './provider.js';

const matchIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export function registerAiRoutes(
  app: FastifyInstance,
  pool: Pool | null,
  ai: AiAdapter | null,
): void {
  app.get('/api/ai/status', async () => {
    if (!ai) {
      return {
        enabled: false,
        provider: 'none',
        model: null,
        callsToday: 0,
        dailyLimit: 0,
        circuitOpen: false,
      };
    }
    return ai.getStatus();
  });

  app.post(
    '/api/matches/:id/ask',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request) => {
      if (!pool) {
        throw new HttpError(503, 'Database unavailable', 'DB_UNAVAILABLE');
      }
      const { id } = matchIdParamsSchema.parse(request.params);
      const { question } = askQuestionSchema.parse(request.body ?? {});
      return answerMatchQuestion(pool, ai, id, question);
    },
  );
}
