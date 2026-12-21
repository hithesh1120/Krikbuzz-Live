import { useState } from 'react';
import type { BallRecord } from '@krikbuzz/shared';

interface RunWormChartProps {
  balls: BallRecord[];
  cycleNumber: number;
  maxOvers: number;
  team1Label: string;
  team2Label: string;
}

interface OverPoint {
  over: number;
  cumulative: number;
  overRuns: number;
  wickets: number;
  totalWickets: number;
}

function buildSeries(balls: BallRecord[], cycle: number, innings: 1 | 2): OverPoint[] {
  const byOver = new Map<number, { runs: number; wickets: number }>();
  for (const ball of balls) {
    if (ball.cycleNumber !== cycle || ball.innings !== innings) continue;
    const prev = byOver.get(ball.overNumber) ?? { runs: 0, wickets: 0 };
    byOver.set(ball.overNumber, {
      runs: prev.runs + ball.totalRuns,
      wickets: prev.wickets + (ball.isWicket ? 1 : 0),
    });
  }
  const overs = [...byOver.keys()].sort((a, b) => a - b);
  if (overs.length === 0) return [];

  const points: OverPoint[] = [{ over: 0, cumulative: 0, overRuns: 0, wickets: 0, totalWickets: 0 }];
  let cumulative = 0;
  let totalWickets = 0;
  for (const ov of overs) {
    const entry = byOver.get(ov)!;
    cumulative += entry.runs;
    totalWickets += entry.wickets;
    points.push({ over: ov, cumulative, overRuns: entry.runs, wickets: entry.wickets, totalWickets });
  }
  return points;
}

export function RunWormChart({
  balls,
  cycleNumber,
  maxOvers,
  team1Label,
  team2Label,
}: RunWormChartProps) {
  const [selectedOver, setSelectedOver] = useState<number | null>(null);

  const s1 = buildSeries(balls, cycleNumber, 1);
  const s2 = buildSeries(balls, cycleNumber, 2);

  if (s1.length <= 1 && s2.length <= 1) {
    return null;
  }

  const width = 460;
  const height = 160;
  const padL = 34;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const rawMax = Math.max(10, ...s1.map((p) => p.cumulative), ...s2.map((p) => p.cumulative));
  const maxRuns = Math.ceil(rawMax / 10) * 10;

  const toX = (over: number) => padL + (over / Math.max(1, maxOvers)) * plotW;
  const toY = (runs: number) => padT + plotH - (runs / maxRuns) * plotH;

  const pathFor = (pts: OverPoint[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.over).toFixed(1)} ${toY(p.cumulative).toFixed(1)}`).join(' ');

  const activePoint1 = selectedOver !== null ? s1.find((p) => p.over === selectedOver) : s1[s1.length - 1];
  const activePoint2 = selectedOver !== null ? s2.find((p) => p.over === selectedOver) : s2[s2.length - 1];

  return (
    <div className="pt-4 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <div className="flex items-center gap-4 text-xs">
          <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            Cumulative Runs (Cycle {cycleNumber})
          </h3>
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
            <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: 'var(--accent-forest)' }} />
            {team1Label}
          </span>
          {s2.length > 1 && (
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: 'var(--accent-ochre)' }} />
              {team2Label}
            </span>
          )}
        </div>

        <div className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
          {selectedOver !== null ? `Over ${selectedOver}: ` : 'Latest: '}
          {activePoint1 && (
            <span style={{ color: 'var(--accent-forest)' }}>
              {team1Label} {activePoint1.cumulative}/{activePoint1.totalWickets}
            </span>
          )}
          {activePoint2 && activePoint2.over > 0 && (
            <>
              {' · '}
              <span style={{ color: 'var(--accent-ochre)' }}>
                {team2Label} {activePoint2.cumulative}/{activePoint2.totalWickets}
              </span>
            </>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Over-by-over cumulative run chart"
        onMouseLeave={() => setSelectedOver(null)}
      >
        {/* Horizontal Y gridlines */}
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          const val = Math.round(maxRuns * frac);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--border-hairline)" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--text-muted)" fontFamily="IBM Plex Mono, monospace">
                {val}
              </text>
            </g>
          );
        })}

        {/* X axis over labels */}
        {Array.from({ length: maxOvers + 1 }, (_, ov) => (
          <text
            key={ov}
            x={toX(ov)}
            y={height - 7}
            textAnchor="middle"
            fontSize="9.5"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
          >
            {ov}
          </text>
        ))}

        {/* Lines */}
        {s1.length > 1 && (
          <path d={pathFor(s1)} fill="none" stroke="var(--accent-forest)" strokeWidth="2.2" strokeLinejoin="round" />
        )}
        {s2.length > 1 && (
          <path d={pathFor(s2)} fill="none" stroke="var(--accent-ochre)" strokeWidth="2.2" strokeLinejoin="round" />
        )}

        {/* Interactive over dots + wicket markers */}
        {s1.slice(1).map((p) => (
          <g key={`p1-${p.over}`} onMouseEnter={() => setSelectedOver(p.over)} onClick={() => setSelectedOver(p.over)} className="cursor-pointer">
            <circle cx={toX(p.over)} cy={toY(p.cumulative)} r={p.wickets > 0 ? 4.5 : 3} fill={p.wickets > 0 ? 'var(--accent-crimson)' : 'var(--accent-forest)'} />
            <title>{`${team1Label} Over ${p.over}: ${p.cumulative}/${p.totalWickets} (+${p.overRuns} runs${p.wickets ? `, ${p.wickets} wkt` : ''})`}</title>
          </g>
        ))}
        {s2.slice(1).map((p) => (
          <g key={`p2-${p.over}`} onMouseEnter={() => setSelectedOver(p.over)} onClick={() => setSelectedOver(p.over)} className="cursor-pointer">
            <circle cx={toX(p.over)} cy={toY(p.cumulative)} r={p.wickets > 0 ? 4.5 : 3} fill={p.wickets > 0 ? 'var(--accent-crimson)' : 'var(--accent-ochre)'} />
            <title>{`${team2Label} Over ${p.over}: ${p.cumulative}/${p.totalWickets} (+${p.overRuns} runs${p.wickets ? `, ${p.wickets} wkt` : ''})`}</title>
          </g>
        ))}
      </svg>

      <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
        X-axis: completed overs · Red dots mark overs with a wicket. Hover or tap a point for over detail.
      </p>
    </div>
  );
}
