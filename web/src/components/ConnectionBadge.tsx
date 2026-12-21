import { Radio, RefreshCw, WifiOff } from 'lucide-react';
import type { ConnectionState } from '../lib/wsClient';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
}

export function ConnectionBadge({ state, lastSeq }: ConnectionBadgeProps) {
  const isLive = state === 'LIVE';
  const isOffline = state === 'OFFLINE';

  const label =
    state === 'LIVE'
      ? 'LIVE'
      : state === 'CATCHING_UP'
        ? 'CATCHING UP'
        : state === 'RECONNECTING'
          ? 'RECONNECTING'
          : 'OFFLINE';

  const color = isLive
    ? 'var(--accent-turf)'
    : isOffline
      ? 'var(--accent-crimson)'
      : 'var(--accent-amber)';

  const bg = isLive
    ? 'var(--accent-turf-soft)'
    : isOffline
      ? 'var(--accent-crimson-soft)'
      : 'var(--accent-amber-soft)';

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wider border font-mono-num"
      style={{ color, backgroundColor: bg, borderColor: color }}
      aria-label={`Connection status ${label}, sequence ${lastSeq}`}
    >
      {isLive ? (
        <span
          className="h-2 w-2 rounded-full animate-live-dot"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
      ) : isOffline ? (
        <WifiOff className="w-3 h-3" aria-hidden="true" />
      ) : (
        <RefreshCw className="w-3 h-3" aria-hidden="true" />
      )}
      <span>{label}</span>
      <span className="opacity-75">#{lastSeq}</span>
      <Radio className="w-3 h-3 hidden sm:inline opacity-60" aria-hidden="true" />
    </div>
  );
}
