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

function teamColor(teamId: string): string {
  return teamId === 'DCB' ? 'var(--team-dcb)' : 'var(--team-mrm)';
}

export function RunWormChart({
  balls,
  cycleNumber,
  maxOvers,
  team1Label,
  team2Label,
}: RunWormChartProps) {
  const color1 = teamColor(team1Label);
  const color2 = teamColor(team2Label);
  const [selectedOver, setSelectedOver] = useState<number | null>(null);
  const s1 = buildSeries(balls, cycleNumber, 1);
  const s2 = buildSeries(balls, cycleNumber, 2);

  if (s1.length <= 1 && s2.length <= 1) return null;

  const width = 460;
  const height = 165;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxRuns = Math.ceil(Math.max(10, ...s1.map((p) => p.cumulative), ...s2.map((p) => p.cumulative)) / 10) * 10;

  const toX = (over: number) => padL + (over / Math.max(1, maxOvers)) * plotW;
  const toY = (runs: number) => padT + plotH - (runs / maxRuns) * plotH;
  const toPath = (pts: OverPoint[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.over).toFixed(1)} ${toY(p.cumulative).toFixed(1)}`).join(' ');

  const p1 = selectedOver !== null ? s1.find((p) => p.over === selectedOver) : s1[s1.length - 1];
  const p2 = selectedOver !== null ? s2.find((p) => p.over === selectedOver) : s2[s2.length - 1];

  return (
    <section className="card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-bold">Worm · Cumulative Runs</h3>
          <p className="text-xs tnum" style={{ color: 'var(--text-muted)' }}>
            {selectedOver !== null ? `Over ${selectedOver}: ` : 'Current: '}
            {p1 && <strong style={{ color: color1 }}>{team1Label} {p1.cumulative}/{p1.totalWickets}</strong>}
            {p2 && p2.over > 0 && (
              <>
                {' · '}
                <strong style={{ color: color2 }}>{team2Label} {p2.cumulative}/{p2.totalWickets}</strong>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: color1 }} />
            {team1Label}
          </span>
          {s2.length > 1 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: color2 }} />
              {team2Label}
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Run worm cumulative runs chart"
        onMouseLeave={() => setSelectedOver(null)}
      >
        {[0, 0.5, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--border)" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="11" fill="var(--text-muted)">
                {Math.round(maxRuns * f)}
              </text>
            </g>
          );
        })}

        {Array.from({ length: maxOvers + 1 }, (_, ov) => (
          <text key={ov} x={toX(ov)} y={height - 6} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
            {ov}
          </text>
        ))}

        {s1.length > 1 && <path d={toPath(s1)} fill="none" stroke={color1} strokeWidth="2.4" strokeLinejoin="round" />}
        {s2.length > 1 && <path d={toPath(s2)} fill="none" stroke={color2} strokeWidth="2.4" strokeLinejoin="round" />}

        {s1.slice(1).map((p) => (
          <g key={`1-${p.over}`} onMouseEnter={() => setSelectedOver(p.over)} onClick={() => setSelectedOver(p.over)} className="cursor-pointer">
            <circle cx={toX(p.over)} cy={toY(p.cumulative)} r={p.wickets > 0 ? 4.5 : 3} fill={p.wickets > 0 ? 'var(--danger)' : color1} />
            <title>{`${team1Label} Over ${p.over}: ${p.cumulative}/${p.totalWickets} (+${p.overRuns})`}</title>
          </g>
        ))}
        {s2.slice(1).map((p) => (
          <g key={`2-${p.over}`} onMouseEnter={() => setSelectedOver(p.over)} onClick={() => setSelectedOver(p.over)} className="cursor-pointer">
            <circle cx={toX(p.over)} cy={toY(p.cumulative)} r={p.wickets > 0 ? 4.5 : 3} fill={p.wickets > 0 ? 'var(--danger)' : color2} />
            <title>{`${team2Label} Over ${p.over}: ${p.cumulative}/${p.totalWickets} (+${p.overRuns})`}</title>
          </g>
        ))}
      </svg>
    </section>
  );
}
