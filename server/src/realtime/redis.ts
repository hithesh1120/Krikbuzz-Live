import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';

export type MessageHandler = (channel: string, message: string) => void;

export interface RealtimeBus {
  readonly mode: 'redis' | 'local';
  readonly isDegraded: boolean;
  publish(channel: string, message: string): Promise<void>;
  subscribe(channel: string, handler: MessageHandler): Promise<void>;
  unsubscribe(channel: string, handler: MessageHandler): Promise<void>;
  getCommandClient(): Redis | null;
  close(): Promise<void>;
}

/**
 * In-process pub/sub fallback strictly for local single-instance development
 * and unit tests when REDIS_URL is not configured.
 */
export function createLocalBus(): RealtimeBus {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);
  const handlerMap = new WeakMap<MessageHandler, (msg: string) => void>();

  return {
    mode: 'local',
    isDegraded: true,
    async publish(channel, message) {
      emitter.emit(channel, message);
    },
    async subscribe(channel, handler) {
      const wrapped = (message: string) => handler(channel, message);
      handlerMap.set(handler, wrapped);
      emitter.on(channel, wrapped);
    },
    async unsubscribe(channel, handler) {
      const wrapped = handlerMap.get(handler);
      if (wrapped) {
        emitter.off(channel, wrapped);
        handlerMap.delete(handler);
      }
    },
    getCommandClient() {
      return null;
    },
    async close() {
      emitter.removeAllListeners();
    },
  };
}

export function createRedisBus(redisUrl: string): RealtimeBus {
  const pub = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });
  const sub = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  const channelHandlers = new Map<string, Set<MessageHandler>>();
  let degraded = false;

  const markStatus = (isDown: boolean) => {
    degraded = isDown;
  };
  pub.on('error', () => markStatus(true));
  pub.on('ready', () => markStatus(false));
  sub.on('error', () => markStatus(true));

  sub.on('message', (channel, message) => {
    const handlers = channelHandlers.get(channel);
    if (!handlers) return;
    for (const handler of handlers) {
      handler(channel, message);
    }
  });

  return {
    mode: 'redis',
    get isDegraded() {
      return degraded || pub.status !== 'ready';
    },
    async publish(channel, message) {
      await pub.publish(channel, message);
    },
    async subscribe(channel, handler) {
      let handlers = channelHandlers.get(channel);
      const isFirst = !handlers;
      if (!handlers) {
        handlers = new Set();
        channelHandlers.set(channel, handlers);
      }
      handlers.add(handler);
      if (isFirst) {
        await sub.subscribe(channel);
      }
    },
    async unsubscribe(channel, handler) {
      const handlers = channelHandlers.get(channel);
      if (!handlers) return;
      handlers.delete(handler);
      if (handlers.size === 0) {
        channelHandlers.delete(channel);
        await sub.unsubscribe(channel);
      }
    },
    getCommandClient() {
      return pub;
    },
    async close() {
      channelHandlers.clear();
      await Promise.allSettled([sub.quit(), pub.quit()]);
    },
  };
}
