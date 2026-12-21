interface TeamBadgeProps {
  teamId: string;
  size?: number;
}

const TEAM_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  DCB: { bg: '#92400e', border: '#f5cb7f', text: '#fff8ee' },
  MRM: { bg: '#1e3a5f', border: '#93b9e6', text: '#f4f8fc' },
};

export function TeamBadge({ teamId, size = 28 }: TeamBadgeProps) {
  const s = TEAM_STYLES[teamId] ?? { bg: '#374151', border: '#d1d5db', text: '#ffffff' };
  const label = teamId.slice(0, 3).toUpperCase();

  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-sm font-display font-bold tracking-wider shrink-0 select-none"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
        backgroundColor: s.bg,
        color: s.text,
        border: `1.5px solid ${s.border}`,
        lineHeight: 1,
      }}
    >
      {label}
    </span>
  );
}
