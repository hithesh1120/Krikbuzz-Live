import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';

const subscribeSchema = z.object({
  endpoint: z.string().trim().min(1).max(2048),
  keys: z
    .object({
      p256dh: z.string().optional(),
      auth: z.string().optional(),
    })
    .optional(),
  matchId: z.string().trim().min(1).max(64).optional(),
  events: z.array(z.enum(['wicket', 'six', 'innings_end'])).optional(),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().trim().min(1).max(2048),
});

interface PushSubscriptionRecord {
  endpoint: string;
  keys?: { p256dh?: string; auth?: string };
  matchId: string;
  events: Array<'wicket' | 'six' | 'innings_end'>;
  createdAt: string;
}

export function registerPushRoutes(app: FastifyInstance, env: AppEnv): void {
  const subscriptions = new Map<string, PushSubscriptionRecord>();
  const vapidConfigured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

  app.get('/api/push/status', async () => ({
    vapidConfigured,
    vapidPublicKey: env.VAPID_PUBLIC_KEY ?? null,
    subscriberCount: subscriptions.size,
  }));

  app.post('/api/push/subscribe', async (request, reply) => {
    const parsed = subscribeSchema.parse(request.body ?? {});
    const record: PushSubscriptionRecord = {
      endpoint: parsed.endpoint,
      keys: parsed.keys,
      matchId: parsed.matchId ?? 'demo',
      events: parsed.events ?? ['wicket'],
      createdAt: new Date().toISOString(),
    };
    subscriptions.set(parsed.endpoint, record);
    return reply.code(201).send({
      subscribed: true,
      vapidConfigured,
      deliveryMode: vapidConfigured ? 'web-push' : 'browser-notification',
      events: record.events,
    });
  });

  app.delete('/api/push/subscribe', async (request) => {
    const parsed = unsubscribeSchema.parse(request.body ?? {});
    const removed = subscriptions.delete(parsed.endpoint);
    return {
      subscribed: false,
      removed,
    };
  });
}
