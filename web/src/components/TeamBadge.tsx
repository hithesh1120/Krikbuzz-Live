export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
        <circle cx="14" cy="14" r="13" fill="var(--brand)" />
        <path
          d="M7.5 6.8 C12.2 11.2, 12.2 16.8, 7.5 21.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeDasharray="2 1.8"
          strokeLinecap="round"
        />
        <path
          d="M20.5 6.8 C15.8 11.2, 15.8 16.8, 20.5 21.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeDasharray="2 1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[17px] font-extrabold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
        krikbuzz
        <span className="ml-0.5 text-[11px] font-bold uppercase px-1.5 py-0.5 rounded-sm align-middle" style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}>
          live
        </span>
      </span>
    </span>
  );
}

interface TeamBadgeProps {
  teamId: string;
  size?: number;
}

const TEAM_COLORS: Record<string, { bg: string; ring: string; fg: string }> = {
  DCB: { bg: '#c2410c', ring: '#ffedd5', fg: '#ffffff' },
  MRM: { bg: '#0369a1', ring: '#e0f2fe', fg: '#ffffff' },
};

export function TeamBadge({ teamId, size = 32 }: TeamBadgeProps) {
  const c = TEAM_COLORS[teamId] ?? { bg: '#374151', ring: '#e5e7eb', fg: '#ffffff' };
  const initials = teamId.slice(0, 3).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-full font-bold shrink-0 tracking-tight"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.34)),
        backgroundColor: c.bg,
        color: c.fg,
        boxShadow: `inset 0 0 0 2px ${c.ring}`,
      }}
    >
      {initials}
    </span>
  );
}
