import type { ConnectionState } from '../lib/wsClient';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
  latencyMs?: number | null;
}

export function ConnectionBadge({ state, lastSeq, latencyMs }: ConnectionBadgeProps) {
  const isLive = state === 'LIVE';
  const isOffline = state === 'OFFLINE';

  const label = isLive ? 'LIVE' : isOffline ? 'OFFLINE' : 'SYNCING';

  const dot = isLive ? '#ef3b3b' : isOffline ? '#94a3b8' : '#f59e0b';
  const fg = isLive ? '#f87171' : isOffline ? '#cbd5e1' : '#fbbf24';
  const bg = isLive
    ? 'rgba(239, 59, 59, 0.14)'
    : isOffline
      ? 'rgba(148, 163, 184, 0.14)'
      : 'rgba(245, 158, 11, 0.14)';
  const border = isLive
    ? 'rgba(239, 59, 59, 0.5)'
    : isOffline
      ? 'rgba(148, 163, 184, 0.35)'
      : 'rgba(245, 158, 11, 0.45)';

  const tooltip = isLive
    ? `WebSocket: Connected · Sequence #${lastSeq}${latencyMs !== null && latencyMs !== undefined ? ` · Last latency ${latencyMs}ms` : ''}`
    : isOffline
      ? `WebSocket: Offline · Viewing cached match state (#${lastSeq})`
      : `WebSocket: Reconnecting and replaying missed balls from #${lastSeq}`;

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap select-none ${isLive ? 'glow-live-red' : ''}`}
      style={{ backgroundColor: bg, color: fg, border: `1px solid ${border}` }}
      aria-label={tooltip}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${isLive ? 'live-dot' : ''}`}
        style={{ backgroundColor: dot }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
