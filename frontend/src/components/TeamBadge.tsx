export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2 select-none">
      <svg viewBox="0 0 28 28" aria-hidden="true" className="w-[22px] h-[22px] min-[380px]:w-6 min-[380px]:h-6 sm:w-7 sm:h-7 shrink-0">
        <defs>
          <linearGradient id="kb-ball-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
        </defs>
        <circle cx="14" cy="14" r="13" fill="url(#kb-ball-grad)" />
        <path
          d="M8.2 6.8 C12.4 11.2, 12.4 16.8, 8.2 21.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.65"
          strokeDasharray="2 1.8"
          strokeLinecap="round"
        />
        <path
          d="M19.8 6.8 C15.6 11.2, 15.6 16.8, 19.8 21.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.65"
          strokeDasharray="2 1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className="inline-flex items-center gap-1 sm:gap-1.5 leading-none">
        <span
          className="text-[14px] min-[380px]:text-[16px] sm:text-[18px] font-bold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          krikbuzz
        </span>
        <span
          className="text-[8.5px] min-[380px]:text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1 sm:px-1.5 py-0.5 rounded-full"
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.14)',
            color: 'var(--danger)',
            border: '1px solid rgba(220, 38, 38, 0.3)',
          }}
        >
          LIVE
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
  DCB: { bg: '#c2410c', ring: 'rgba(255, 237, 213, 0.85)', fg: '#ffffff' },
  MRM: { bg: '#0369a1', ring: 'rgba(224, 242, 254, 0.85)', fg: '#ffffff' },
};

export function TeamBadge({ teamId, size = 32 }: TeamBadgeProps) {
  const c = TEAM_COLORS[teamId] ?? { bg: '#334155', ring: '#e2e8f0', fg: '#ffffff' };
  const initials = teamId.slice(0, 3).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-full font-display font-extrabold shrink-0 tracking-wide"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.38)),
        backgroundColor: c.bg,
        color: c.fg,
        boxShadow: `inset 0 0 0 2px ${c.ring}`,
      }}
    >
      {initials}
    </span>
  );
}
