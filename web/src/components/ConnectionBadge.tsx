import type { ConnectionState } from '../lib/wsClient';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
}

export function ConnectionBadge({ state, lastSeq }: ConnectionBadgeProps) {
  const isLive = state === 'LIVE';
  const label =
    isLive ? 'Live' : state === 'CATCHING_UP' ? 'Syncing' : state === 'RECONNECTING' ? 'Reconnecting' : 'Offline';
  const dot =
    isLive ? '#16a34a' : state === 'OFFLINE' ? '#dc2626' : '#d97706';

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
      style={{ color: 'var(--text-secondary)' }}
      aria-label={`Connection ${label}, sequence ${lastSeq}`}
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${isLive ? 'live-dot' : ''}`}
        style={{ backgroundColor: dot }}
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className="tnum text-[11px]" style={{ color: 'var(--text-muted)' }}>
        #{lastSeq}
      </span>
    </span>
  );
}
