import { useEffect, useRef, useState } from 'react';
import type { BallRecord, ScoreSnapshot } from '@krikbuzz/shared';
import {
  buildWsUrl,
  computeReconnectDelay,
  writeStoredLastSeq,
  type ConnectionState,
} from '../lib/wsClient';

export interface WsBallEvent {
  type: 'ball';
  seq: number;
  matchId: string;
  cycleNumber: number;
  ball: BallRecord;
  scoreSnapshot: ScoreSnapshot;
  replayed?: boolean;
}

export interface WsAnyEvent {
  type: string;
  seq?: number;
  [key: string]: unknown;
}

interface UseMatchSocketOptions {
  matchId: string;
  initialLastSeq: number | null;
  enabled: boolean;
  onBall: (event: WsBallEvent) => void;
  onEvent?: (event: WsAnyEvent) => void;
}

export function useMatchSocket(options: UseMatchSocketOptions): {
  connectionState: ConnectionState;
  lastSeq: number;
  latencyMs: number | null;
} {
  const { matchId, initialLastSeq, enabled, onBall, onEvent } = options;
  const [connectionState, setConnectionState] = useState<ConnectionState>('OFFLINE');
  const [lastSeq, setLastSeq] = useState<number>(initialLastSeq ?? 0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const lastSeqRef = useRef<number>(initialLastSeq ?? 0);
  const onBallRef = useRef(onBall);
  const onEventRef = useRef(onEvent);
  onBallRef.current = onBall;
  onEventRef.current = onEvent;

  useEffect(() => {
    if (initialLastSeq !== null && initialLastSeq > lastSeqRef.current) {
      lastSeqRef.current = initialLastSeq;
      setLastSeq(initialLastSeq);
      writeStoredLastSeq(matchId, initialLastSeq);
    }
  }, [matchId, initialLastSeq]);

  const hasInitialSeq = initialLastSeq !== null;

  useEffect(() => {
    if (!enabled || !hasInitialSeq) return;

    let cancelled = false;
    let attempt = 0;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      setConnectionState(attempt === 0 ? 'CATCHING_UP' : 'RECONNECTING');

      const socket = new WebSocket(buildWsUrl(matchId, lastSeqRef.current));
      ws = socket;

      socket.onopen = () => {
        if (cancelled) {
          socket.close();
          return;
        }
        attempt = 0;
        setConnectionState('LIVE');
      };

      socket.onmessage = (evt) => {
        if (cancelled) return;
        let payload: WsAnyEvent;
        try {
          payload = JSON.parse(String(evt.data)) as WsAnyEvent;
        } catch {
          return;
        }

        if (payload.type === 'ball' && typeof payload.seq === 'number') {
          if (payload.seq <= lastSeqRef.current) {
            return; // Ignore duplicate or stale balls
          }

          if (lastSeqRef.current > 0 && payload.seq > lastSeqRef.current + 1) {
            // Gap detected — reconnect from last validated seq so server replays missed balls
            setConnectionState('CATCHING_UP');
            socket.close(4001, 'Gap detected');
            return;
          }

          onBallRef.current(payload as unknown as WsBallEvent);
          const createdRaw = (payload as unknown as WsBallEvent).ball?.createdAt;
          if (createdRaw) {
            const parsedTs = Date.parse(createdRaw);
            if (!Number.isNaN(parsedTs)) {
              const delta = Date.now() - parsedTs;
              if (delta >= 0 && delta < 30_000) {
                setLatencyMs(Math.round(delta));
              }
            }
          }
          // Advance lastSeq strictly AFTER the ball event is validated & applied
          lastSeqRef.current = payload.seq;
          setLastSeq(payload.seq);
          writeStoredLastSeq(matchId, payload.seq);
          return;
        }

        onEventRef.current?.(payload);
      };

      socket.onclose = () => {
        if (cancelled) return;
        setConnectionState('RECONNECTING');
        const delay = computeReconnectDelay(attempt);
        attempt += 1;
        retryTimer = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        if (cancelled) return;
        socket.close();
      };
    };

    connect();

    const handleOffline = () => setConnectionState('OFFLINE');
    const handleOnline = () => {
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        attempt = 0;
        connect();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (ws) ws.close();
    };
  }, [matchId, enabled, hasInitialSeq]);

  return { connectionState, lastSeq, latencyMs };
}
