import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Pool } from 'pg';
import { WebSocket, WebSocketServer } from 'ws';
import type { BallRecord } from '@krikbuzz/shared';
import { getBallsSince, matchExists } from '../matches/repository.js';
import { matchChannel } from '../simulator/deliveryService.js';
import type { MessageHandler, RealtimeBus } from './redis.js';

const MAX_CLIENT_BUFFER = 256;
const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MiB backpressure limit
const REPLAY_PAGE_SIZE = 200;
const HEARTBEAT_INTERVAL_MS = 25_000;

interface WireEvent {
  type: string;
  seq?: number;
  [key: string]: unknown;
}

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  mode: 'replaying' | 'live';
  lastSentSeq: number | null;
  pendingBalls: WireEvent[];
  pendingOther: WireEvent[];
  isAlive: boolean;
  gapFilling: boolean;
  closed: boolean;
}

export interface WsHubStats {
  rooms: number;
  connections: number;
  replaysStarted: number;
  gapsFilled: number;
  slowClientsDropped: number;
}

export interface WsHub {
  attach(server: Server): void;
  close(): Promise<void>;
  getStats(): WsHubStats;
}

function parseUpgradeParams(urlString: string | undefined): {
  validPath: boolean;
  matchId: string | null;
  since: number | null;
  error: string | null;
} {
  if (!urlString) {
    return { validPath: false, matchId: null, since: null, error: 'Missing URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlString, 'http://localhost');
  } catch {
    return { validPath: false, matchId: null, since: null, error: 'Invalid URL' };
  }

  if (parsed.pathname !== '/ws' && parsed.pathname !== '/api/ws') {
    return { validPath: false, matchId: null, since: null, error: 'Not /ws' };
  }

  const matchId = parsed.searchParams.get('matchId')?.trim() ?? '';
  if (!matchId || matchId.length > 64) {
    return { validPath: true, matchId: null, since: null, error: 'matchId query parameter is required' };
  }

  const sinceRaw = parsed.searchParams.get('since');
  if (sinceRaw === null || sinceRaw === '') {
    return { validPath: true, matchId, since: null, error: null };
  }

  if (!/^\d+$/.test(sinceRaw)) {
    return { validPath: true, matchId, since: null, error: 'since must be a non-negative integer' };
  }

  const sinceNum = Number(sinceRaw);
  if (!Number.isSafeInteger(sinceNum) || sinceNum < 0) {
    return { validPath: true, matchId, since: null, error: 'since out of range' };
  }

  return { validPath: true, matchId, since: sinceNum, error: null };
}

function rejectUpgrade(socket: Duplex, status: number, message: string): void {
  const statusText = status === 404 ? 'Not Found' : 'Bad Request';
  socket.write(
    `HTTP/1.1 ${status} ${statusText}\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n${message}`,
  );
  socket.destroy();
}

function ballRecordToWireEvent(matchId: string, ball: BallRecord): WireEvent {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId,
    cycleNumber: ball.cycleNumber,
    ball,
    scoreSnapshot: ball.scoreSnapshot,
    replayed: true,
  };
}

export function createWsHub(
  pool: Pool | null,
  bus: RealtimeBus,
  instanceId: string,
): WsHub {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });
  const rooms = new Map<string, Set<ClientSession>>();
  const roomHandlers = new Map<string, MessageHandler>();
  let heartbeatTimer: NodeJS.Timeout | null = null;

  const stats: WsHubStats = {
    rooms: 0,
    connections: 0,
    replaysStarted: 0,
    gapsFilled: 0,
    slowClientsDropped: 0,
  };

  const dropSlowClient = (session: ClientSession, reason: string) => {
    if (session.closed) return;
    session.closed = true;
    stats.slowClientsDropped += 1;
    try {
      session.ws.close(1013, reason);
    } catch {
      session.ws.terminate();
    }
  };

  const sendSafe = (session: ClientSession, payload: WireEvent): boolean => {
    if (session.closed || session.ws.readyState !== WebSocket.OPEN) return false;
    if (session.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      dropSlowClient(session, 'Slow consumer backpressure exceeded');
      return false;
    }
    try {
      session.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      session.closed = true;
      return false;
    }
  };

  const bufferBall = (session: ClientSession, event: WireEvent): boolean => {
    if (session.pendingBalls.length >= MAX_CLIENT_BUFFER) {
      dropSlowClient(session, 'Replay buffer overflow — reconnect with lastSeq');
      return false;
    }
    session.pendingBalls.push(event);
    return true;
  };

  const bufferOther = (session: ClientSession, event: WireEvent): boolean => {
    if (session.pendingOther.length >= MAX_CLIENT_BUFFER) {
      session.pendingOther.shift();
    }
    session.pendingOther.push(event);
    return true;
  };

  const removeSession = async (session: ClientSession) => {
    session.closed = true;
    const room = rooms.get(session.matchId);
    if (!room) return;
    room.delete(session);
    stats.connections = Math.max(0, stats.connections - 1);

    if (room.size === 0) {
      rooms.delete(session.matchId);
      stats.rooms = rooms.size;
      const handler = roomHandlers.get(session.matchId);
      roomHandlers.delete(session.matchId);
      if (handler) {
        await bus.unsubscribe(matchChannel(session.matchId), handler).catch(() => undefined);
      }
    }
  };

  const ensureRoomSubscription = async (matchId: string): Promise<Set<ClientSession>> => {
    let room = rooms.get(matchId);
    if (room) return room;

    room = new Set();
    rooms.set(matchId, room);
    stats.rooms = rooms.size;

    const handler: MessageHandler = (_channel, rawMessage) => {
      let event: WireEvent;
      try {
        event = JSON.parse(rawMessage) as WireEvent;
      } catch {
        return;
      }
      const activeRoom = rooms.get(matchId);
      if (!activeRoom) return;

      for (const session of activeRoom) {
        handleIncomingEvent(session, event);
      }
    };

    roomHandlers.set(matchId, handler);
    await bus.subscribe(matchChannel(matchId), handler);
    return room;
  };

  const drainPendingBallsSync = (session: ClientSession): number | null => {
    if (session.pendingBalls.length === 0) return null;
    session.pendingBalls.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));

    while (session.pendingBalls.length > 0 && !session.closed) {
      const next = session.pendingBalls[0]!;
      const seq = typeof next.seq === 'number' ? next.seq : null;
      if (seq === null) {
        session.pendingBalls.shift();
        continue;
      }

      if (session.lastSentSeq !== null && seq <= session.lastSentSeq) {
        session.pendingBalls.shift();
        continue;
      }

      if (session.lastSentSeq !== null && seq > session.lastSentSeq + 1) {
        // Gap detected between lastSentSeq and next buffered ball — must fetch from PostgreSQL
        return session.lastSentSeq;
      }

      session.pendingBalls.shift();
      if (!sendSafe(session, next)) return null;
      session.lastSentSeq = seq;
    }

    return null;
  };

  const runReplayAndSwitchLive = async (session: ClientSession, initialSince: number) => {
    if (!pool) {
      session.mode = 'live';
      return;
    }

    stats.replaysStarted += 1;
    let cursorSeq = initialSince;
    session.lastSentSeq = initialSince;

    try {
      while (!session.closed) {
        // 1. Page persisted balls across ALL cycles strictly ascending
        let page = await getBallsSince(pool, session.matchId, cursorSeq, REPLAY_PAGE_SIZE);
        while (page.length > 0 && !session.closed) {
          for (const ball of page) {
            if (session.closed) break;
            if (session.lastSentSeq !== null && ball.seq <= session.lastSentSeq) continue;
            const sent = sendSafe(session, ballRecordToWireEvent(session.matchId, ball));
            if (!sent) return;
            session.lastSentSeq = ball.seq;
            cursorSeq = ball.seq;
          }
          if (page.length < REPLAY_PAGE_SIZE) break;
          page = await getBallsSince(pool, session.matchId, cursorSeq, REPLAY_PAGE_SIZE);
        }

        if (session.closed) return;

        // 2. Drain buffered live ball events synchronously (no await gap before switching to 'live'!)
        const gapFrom = drainPendingBallsSync(session);
        if (gapFrom !== null) {
          stats.gapsFilled += 1;
          cursorSeq = gapFrom;
          continue; // Fetch missing range from PostgreSQL before advancing
        }

        if (session.pendingBalls.length === 0) {
          while (session.pendingOther.length > 0 && !session.closed) {
            const other = session.pendingOther.shift()!;
            sendSafe(session, other);
          }
          // Atomic synchronous transition: no await between empty check and mode='live'
          session.mode = 'live';
          session.gapFilling = false;
          return;
        }
      }
    } catch {
      dropSlowClient(session, 'Replay error — please reconnect');
    }
  };

  const handleIncomingEvent = (session: ClientSession, event: WireEvent) => {
    if (session.closed) return;

    if (event.type !== 'ball' || typeof event.seq !== 'number') {
      if (session.mode === 'replaying') {
        bufferOther(session, event);
      } else {
        sendSafe(session, event);
      }
      return;
    }

    const seq = event.seq;

    if (session.mode === 'replaying') {
      bufferBall(session, event);
      return;
    }

    // Live mode: enforce strictly ascending sequence per socket
    if (session.lastSentSeq !== null && seq <= session.lastSentSeq) {
      return; // Ignore duplicate or stale sequence
    }

    if (session.lastSentSeq !== null && seq > session.lastSentSeq + 1) {
      // Gap detected on live stream → transition to replaying & backfill from PostgreSQL
      stats.gapsFilled += 1;
      session.mode = 'replaying';
      bufferBall(session, event);
      if (!session.gapFilling) {
        session.gapFilling = true;
        void runReplayAndSwitchLive(session, session.lastSentSeq);
      }
      return;
    }

    if (sendSafe(session, event)) {
      session.lastSentSeq = seq;
    }
  };

  const onUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const parsed = parseUpgradeParams(req.url);
    if (!parsed.validPath) {
      return; // Let other handlers ignore/handle non-/ws upgrades
    }
    if (parsed.error || !parsed.matchId) {
      rejectUpgrade(socket, 400, parsed.error ?? 'Invalid WebSocket query parameters');
      return;
    }

    const matchId = parsed.matchId;
    const since = parsed.since;

    void (async () => {
      if (pool) {
        const exists = await matchExists(pool, matchId).catch(() => false);
        if (!exists) {
          rejectUpgrade(socket, 404, 'Match not found');
          return;
        }
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        void (async () => {
          const room = await ensureRoomSubscription(matchId);
          const session: ClientSession = {
            ws,
            matchId,
            mode: since !== null ? 'replaying' : 'live',
            lastSentSeq: since,
            pendingBalls: [],
            pendingOther: [],
            isAlive: true,
            gapFilling: since !== null,
            closed: false,
          };

          // Register in room IMMEDIATELY before any PostgreSQL replay query!
          room.add(session);
          stats.connections += 1;

          ws.on('pong', () => {
            session.isAlive = true;
          });

          ws.on('close', () => {
            void removeSession(session);
          });

          ws.on('error', () => {
            void removeSession(session);
          });

          if (since !== null) {
            void runReplayAndSwitchLive(session, since);
          } else {
            // Optional hello metadata is safe; live balls are strictly type:"ball" + seq
            sendSafe(session, { type: 'subscribed', matchId, mode: 'live', instanceId });
          }
        })();
      });
    })();
  };

  const startHeartbeat = () => {
    if (heartbeatTimer) return;
    heartbeatTimer = setInterval(() => {
      for (const room of rooms.values()) {
        for (const session of room) {
          if (!session.isAlive) {
            session.closed = true;
            session.ws.terminate();
            continue;
          }
          session.isAlive = false;
          try {
            session.ws.ping();
          } catch {
            session.closed = true;
            session.ws.terminate();
          }
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  };

  return {
    attach(server: Server) {
      server.on('upgrade', onUpgrade);
      startHeartbeat();
    },
    async close() {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      for (const room of rooms.values()) {
        for (const session of room) {
          session.closed = true;
          try {
            session.ws.close(1001, 'Server shutting down');
          } catch {
            session.ws.terminate();
          }
        }
      }
      rooms.clear();
      stats.rooms = 0;
      stats.connections = 0;
      const unsubs = [...roomHandlers.entries()].map(([matchId, handler]) =>
        bus.unsubscribe(matchChannel(matchId), handler).catch(() => undefined),
      );
      roomHandlers.clear();
      await Promise.allSettled(unsubs);
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    },
    getStats() {
      return { ...stats };
    },
  };
}
