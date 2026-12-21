interface TeamBadgeProps {
  teamId: string;
  size?: number;
}

const TEAM_PALETTES: Record<string, { bg: string; fg: string; accent: string }> = {
  DCB: { bg: '#0d4a35', fg: '#f4f7f8', accent: '#f59e0b' },
  MRM: { bg: '#153a4d', fg: '#f4f7f8', accent: '#10b981' },
};

export function TeamBadge({ teamId, size = 36 }: TeamBadgeProps) {
  const palette = TEAM_PALETTES[teamId] ?? { bg: '#1e2b32', fg: '#f4f7f8', accent: '#10b981' };
  const label = teamId.slice(0, 3).toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M20 2 L35 8 L35 22 C35 30 27 36 20 38 C13 36 5 30 5 22 L5 8 Z"
        fill={palette.bg}
        stroke={palette.accent}
        strokeWidth="2"
      />
      <text
        x="20"
        y="24"
        textAnchor="middle"
        fill={palette.fg}
        fontSize="11"
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="0.5"
      >
        {label}
      </text>
    </svg>
  );
}
