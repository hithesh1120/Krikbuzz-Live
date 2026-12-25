import type { BallRecord } from '@krikbuzz/shared';

export interface BallBadgeStyle {
  bg: string;
  fg: string;
  border: string;
  accent?: string;
}

export function ballBadgeColors(
  ball: Pick<BallRecord, 'isWicket' | 'runsOffBat' | 'extraType' | 'totalRuns'>,
): BallBadgeStyle {
  if (ball.isWicket) {
    return {
      bg: 'var(--ball-wkt-bg)',
      fg: 'var(--ball-wkt-fg)',
      border: 'var(--ball-wkt-border)',
      accent: 'var(--ball-wkt-accent)',
    };
  }
  if (ball.runsOffBat === 6) {
    return {
      bg: 'var(--ball-six-bg)',
      fg: 'var(--ball-six-fg)',
      border: 'var(--ball-six-border)',
      accent: 'var(--ball-six-accent)',
    };
  }
  if (ball.runsOffBat === 4) {
    return {
      bg: 'var(--ball-four-bg)',
      fg: 'var(--ball-four-fg)',
      border: 'var(--ball-four-border)',
      accent: 'var(--ball-four-accent)',
    };
  }
  if (
    ball.extraType === 'WD' ||
    ball.extraType === 'NB' ||
    ball.extraType === 'B' ||
    ball.extraType === 'LB'
  ) {
    return {
      bg: 'var(--ball-extra-bg)',
      fg: 'var(--ball-extra-fg)',
      border: 'var(--ball-extra-border)',
    };
  }
  if (ball.totalRuns === 0) {
    return {
      bg: 'var(--ball-dot-bg)',
      fg: 'var(--ball-dot-fg)',
      border: 'var(--ball-dot-border)',
    };
  }
  return {
    bg: 'var(--ball-run-bg)',
    fg: 'var(--ball-run-fg)',
    border: 'var(--ball-run-border)',
  };
}

export function ballBadgeLabel(
  ball: Pick<BallRecord, 'isWicket' | 'extraType' | 'runsExtras' | 'runsOffBat' | 'totalRuns'>,
): string {
  if (ball.extraType === 'WD') return ball.runsExtras > 1 ? `WD+${ball.runsExtras - 1}` : 'WD';
  if (ball.extraType === 'NB') return ball.runsOffBat > 0 ? `NB+${ball.runsOffBat}` : 'NB';
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'B') return `${ball.runsExtras}B`;
  if (ball.extraType === 'LB') return `${ball.runsExtras}LB`;
  if (ball.totalRuns === 0) return '•';
  return String(ball.totalRuns);
}

interface RecentTickerProps {
  balls: BallRecord[];
  cycleNumber: number;
  innings: 1 | 2;
}

export function RecentTicker({ balls, cycleNumber, innings }: RecentTickerProps) {
  const recent = balls
    .filter((b) => b.cycleNumber === cycleNumber && b.innings === innings)
    .slice(-14);

  if (recent.length === 0) {
    return (
      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
        Recent: Waiting for first delivery…
      </div>
    );
  }

  return (
    <div className="relative min-w-0" aria-label="Recent deliveries">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 pr-6">
        <span className="text-[11px] font-semibold uppercase tracking-wider shrink-0" style={{ color: 'var(--text-muted)' }}>
          Recent
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {recent.map((ball, i) => {
            const prev = i > 0 ? recent[i - 1] : null;
            const newOver = prev && prev.overNumber !== ball.overNumber;
            const c = ballBadgeColors(ball);
            const lbl = ballBadgeLabel(ball);
            const isWideBadge = lbl.length >= 2;
            return (
              <span key={ball.seq} className="inline-flex items-center gap-1.5">
                {newOver && (
                  <span
                    className="text-xs font-mono select-none px-0.5"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  >
                    |
                  </span>
                )}
                <span
                  className={`h-6 ${isWideBadge ? 'px-1.5 min-w-[24px] rounded-md' : 'w-6 rounded-full'} inline-flex items-center justify-center font-mono text-[11px] font-bold leading-none`}
                  style={{
                    backgroundColor: c.bg,
                    color: c.fg,
                    border: `1px solid ${c.border}`,
                  }}
                  title={`Over ${ball.overNumber - 1}.${ball.ballInOver}: ${ball.bowlerName} to ${ball.strikerName}, ${ball.commentaryText}`}
                >
                  {lbl}
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 bottom-0 w-7"
        style={{ background: 'linear-gradient(to right, transparent, var(--bg-muted))' }}
      />
    </div>
  );
}
