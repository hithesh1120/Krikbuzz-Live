import type { ConnectionState } from '../lib/wsClient';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
  latencyMs?: number | null;
}

export function ConnectionBadge({ state, lastSeq, latencyMs }: ConnectionBadgeProps) {
  const isLive = state === 'LIVE';
  const isOffline = state === 'OFFLINE';

  const label = isLive
    ? `LIVE · #${lastSeq}`
    : isOffline
      ? 'OFFLINE · CACHED'
      : 'CATCHING UP…';

  const dot = isLive ? '#10b981' : isOffline ? '#ef4444' : '#f59e0b';
  const bg = isLive
    ? 'rgba(16, 185, 129, 0.12)'
    : isOffline
      ? 'rgba(239, 68, 68, 0.14)'
      : 'rgba(245, 158, 11, 0.14)';
  const fg = isLive ? '#059669' : isOffline ? '#dc2626' : '#b45309';
  const border = isLive
    ? 'rgba(16, 185, 129, 0.35)'
    : isOffline
      ? 'rgba(239, 68, 68, 0.38)'
      : 'rgba(245, 158, 11, 0.38)';

  const tooltip = isLive
    ? `WebSocket: Connected · Sequence #${lastSeq}${latencyMs !== null && latencyMs !== undefined ? ` · Last latency ${latencyMs}ms` : ''}`
    : isOffline
      ? `WebSocket: Offline · Viewing cached match state (#${lastSeq})`
      : `WebSocket: Reconnecting and replaying missed balls from #${lastSeq}`;

  return (
    <span
      title={tooltip}
      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-semibold tracking-wide font-mono whitespace-nowrap select-none"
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
