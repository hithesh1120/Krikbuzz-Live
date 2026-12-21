import type { BallRecord } from '@krikbuzz/shared';

export function ballBadgeColors(ball: Pick<BallRecord, 'isWicket' | 'runsOffBat' | 'extraType' | 'totalRuns'>) {
  if (ball.isWicket) {
    return { bg: 'var(--ball-wkt-bg)', fg: 'var(--ball-wkt-fg)' };
  }
  if (ball.runsOffBat === 6) {
    return { bg: 'var(--ball-six-bg)', fg: 'var(--ball-six-fg)' };
  }
  if (ball.runsOffBat === 4) {
    return { bg: 'var(--ball-four-bg)', fg: 'var(--ball-four-fg)' };
  }
  if (ball.extraType === 'WD' || ball.extraType === 'NB' || ball.extraType === 'B' || ball.extraType === 'LB') {
    return { bg: 'var(--ball-extra-bg)', fg: 'var(--ball-extra-fg)' };
  }
  if (ball.totalRuns === 0) {
    return { bg: 'var(--ball-dot-bg)', fg: 'var(--ball-dot-fg)' };
  }
  return { bg: 'var(--bg-muted)', fg: 'var(--text-primary)' };
}

export function ballBadgeLabel(ball: Pick<BallRecord, 'isWicket' | 'extraType' | 'runsExtras' | 'runsOffBat' | 'totalRuns'>) {
  if (ball.extraType === 'WD') return ball.runsExtras > 1 ? `wd${ball.runsExtras}` : 'wd';
  if (ball.extraType === 'NB') return ball.runsOffBat > 0 ? `nb+${ball.runsOffBat}` : 'nb';
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'B') return `${ball.runsExtras}b`;
  if (ball.extraType === 'LB') return `${ball.runsExtras}lb`;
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
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5" aria-label="Recent deliveries">
      <span className="text-xs font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>
        Recent:
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        {recent.map((ball, i) => {
          const prev = i > 0 ? recent[i - 1] : null;
          const newOver = prev && prev.overNumber !== ball.overNumber;
          const c = ballBadgeColors(ball);
          const lbl = ballBadgeLabel(ball);
          const isWideBadge = lbl.length > 2;
          return (
            <span key={ball.seq} className="inline-flex items-center gap-1.5">
              {newOver && (
                <span className="h-4 w-px mx-0.5" style={{ backgroundColor: 'var(--border-strong)' }} aria-hidden="true" />
              )}
              <span
                className={`h-7 ${isWideBadge ? 'px-2 rounded-full' : 'w-7 rounded-full'} inline-flex items-center justify-center tnum text-[11px] font-bold`}
                style={{
                  backgroundColor: c.bg,
                  color: c.fg,
                  border: ball.totalRuns > 0 && ball.runsOffBat < 4 && !ball.extraType && !ball.isWicket ? '1px solid var(--border-strong)' : 'none',
                }}
                title={`Over ${ball.overNumber - 1}.${ball.ballInOver}: ${ball.commentaryText}`}
              >
                {lbl}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
