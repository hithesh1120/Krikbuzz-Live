import type { BallRecord } from '@krikbuzz/shared';

interface RunWormChartProps {
  balls: BallRecord[];
  cycleNumber: number;
  maxOvers: number;
}

interface Point {
  over: number;
  runs: number;
}

function buildSeries(balls: BallRecord[], cycle: number, innings: 1 | 2): Point[] {
  const byOver = new Map<number, number>();
  for (const ball of balls) {
    if (ball.cycleNumber !== cycle || ball.innings !== innings) continue;
    byOver.set(ball.overNumber, (byOver.get(ball.overNumber) ?? 0) + ball.totalRuns);
  }
  const overs = [...byOver.keys()].sort((a, b) => a - b);
  if (overs.length === 0) return [];
  const points: Point[] = [{ over: 0, runs: 0 }];
  let cumulative = 0;
  for (const ov of overs) {
    cumulative += byOver.get(ov) ?? 0;
    points.push({ over: ov, runs: cumulative });
  }
  return points;
}

export function RunWormChart({ balls, cycleNumber, maxOvers }: RunWormChartProps) {
  const s1 = buildSeries(balls, cycleNumber, 1);
  const s2 = buildSeries(balls, cycleNumber, 2);

  if (s1.length === 0 && s2.length === 0) {
    return null;
  }

  const width = 320;
  const height = 110;
  const padX = 24;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const maxRuns = Math.max(
    12,
    ...s1.map((p) => p.runs),
    ...s2.map((p) => p.runs),
  );

  const toX = (over: number) => padX + (over / Math.max(1, maxOvers)) * plotW;
  const toY = (runs: number) => padY + plotH - (runs / maxRuns) * plotH;

  const toPath = (pts: Point[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.over).toFixed(1)} ${toY(p.runs).toFixed(1)}`).join(' ');

  return (
    <div className="surface-card rounded-xl p-3.5" aria-label="Over-by-over cumulative run progression">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Run Worm · Cycle {cycleNumber}
        </span>
        <div className="flex items-center gap-3 text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          {s1.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: 'var(--accent-turf)' }} />
              Inn 1
            </span>
          )}
          {s2.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: 'var(--accent-amber)' }} />
              Inn 2
            </span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Cumulative runs chart">
        {[0, 0.5, 1].map((frac) => {
          const y = padY + plotH * (1 - frac);
          const val = Math.round(maxRuns * frac);
          return (
            <g key={frac}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="var(--border-hairline)" strokeWidth="1" />
              <text x={2} y={y + 3} fontSize="8" fill="var(--text-muted)" fontFamily="JetBrains Mono, monospace">
                {val}
              </text>
            </g>
          );
        })}

        {s1.length > 1 && (
          <path d={toPath(s1)} fill="none" stroke="var(--accent-turf)" strokeWidth="2.2" strokeLinecap="round" />
        )}
        {s2.length > 1 && (
          <path d={toPath(s2)} fill="none" stroke="var(--accent-amber)" strokeWidth="2.2" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}
