import type { ConnectionState } from '../lib/wsClient';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
  inverted?: boolean;
}

export function ConnectionBadge({ state, lastSeq, inverted = false }: ConnectionBadgeProps) {
  const label =
    state === 'LIVE'
      ? 'Live'
      : state === 'CATCHING_UP'
        ? 'Syncing'
        : state === 'RECONNECTING'
          ? 'Reconnecting'
          : 'Offline';

  const dotColor =
    state === 'LIVE'
      ? inverted ? '#4ade80' : '#15803d'
      : state === 'OFFLINE'
        ? inverted ? '#f87171' : '#b42318'
        : inverted ? '#fbbf24' : '#a85b12';

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
      style={{ color: inverted ? 'var(--text-band-muted)' : 'var(--text-muted)' }}
      aria-label={`Feed status ${label}, ball sequence ${lastSeq}`}
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${state === 'LIVE' ? 'animate-live-dot' : ''}`}
        style={{ backgroundColor: dotColor }}
        aria-hidden="true"
      />
      <span style={{ color: inverted ? 'var(--text-band)' : 'var(--text-primary)' }}>{label}</span>
      <span className="font-mono-num text-[11px] opacity-80">#{lastSeq}</span>
    </span>
  );
}
