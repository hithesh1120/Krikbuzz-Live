import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';

interface StatsPanelProps {
  match: MatchSnapshot;
  balls: BallRecord[];
}

interface OverBar {
  over: number;
  runs: number;
  wickets: number;
}

function getOverBars(balls: BallRecord[], cycle: number, innings: 1 | 2, maxOvers: number): OverBar[] {
  const map = new Map<number, OverBar>();
  for (let o = 1; o <= maxOvers; o++) {
    map.set(o, { over: o, runs: 0, wickets: 0 });
  }
  for (const b of balls) {
    if (b.cycleNumber !== cycle || b.innings !== innings) continue;
    const entry = map.get(b.overNumber);
    if (!entry) continue;
    entry.runs += b.totalRuns;
    if (b.isWicket) entry.wickets += 1;
  }
  return [...map.values()];
}

function countDots(balls: BallRecord[], cycle: number, innings: 1 | 2): number {
  return balls.filter(
    (b) => b.cycleNumber === cycle && b.innings === innings && b.isLegal && b.totalRuns === 0 && !b.isWicket,
  ).length;
}

function countBoundaries(inn: InningsState) {
  const batters = Object.values(inn.batters);
  return {
    fours: batters.reduce((s, b) => s + b.fours, 0),
    sixes: batters.reduce((s, b) => s + b.sixes, 0),
  };
}

function SplitBar({
  label,
  leftVal,
  rightVal,
  leftColor,
  rightColor,
}: {
  label: string;
  leftVal: number;
  rightVal: number;
  leftColor: string;
  rightColor: string;
}) {
  const hasValues = leftVal + rightVal > 0;
  const total = Math.max(1, leftVal + rightVal);
  const leftPct = Math.round((leftVal / total) * 100);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="tnum font-bold">{leftVal}</span>
        <span className="font-medium" style={{ color: 'var(--text-muted)' }}>{label}</span>
        <span className="tnum font-bold">{rightVal}</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden flex gap-0.5" style={{ backgroundColor: 'var(--bg-muted)' }}>
        {hasValues && (
          <>
            {leftVal > 0 && (
              <div className="h-full rounded-l-full" style={{ width: `${leftPct}%`, backgroundColor: leftColor }} />
            )}
            {rightVal > 0 && (
              <div className="h-full rounded-r-full flex-1" style={{ backgroundColor: rightColor }} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function teamColor(teamId: string): string {
  return teamId === 'DCB' ? 'var(--team-dcb)' : 'var(--team-mrm)';
}

export function StatsPanel({ match, balls }: StatsPanelProps) {
  const inn1 = match.state.innings1;
  const inn2 = match.state.innings2;
  const color1 = teamColor(inn1.battingTeamId);
  const color2 = teamColor(inn2?.battingTeamId ?? inn1.bowlingTeamId);
  const b1 = getOverBars(balls, match.currentCycle, 1, match.maxOvers);
  const b2 = getOverBars(balls, match.currentCycle, 2, match.maxOvers);

  const maxBar = Math.max(10, ...b1.map((x) => x.runs), ...b2.map((x) => x.runs));
  const chartW = 460;
  const chartH = 170;
  const padL = 30;
  const padB = 26;
  const padT = 22;
  const plotW = chartW - padL - 14;
  const plotH = chartH - padT - padB;
  const slotW = plotW / Math.max(1, match.maxOvers);

  const bnd1 = countBoundaries(inn1);
  const bnd2 = inn2 ? countBoundaries(inn2) : { fours: 0, sixes: 0 };
  const dots1 = countDots(balls, match.currentCycle, 1);
  const dots2 = inn2 ? countDots(balls, match.currentCycle, 2) : 0;

  return (
    <div className="space-y-4">
      {/* Manhattan (Runs per Over) */}
      <section className="card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold">Manhattan · Runs per Over</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Match #{match.currentCycle} · Red markers indicate wickets in that over
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color1 }} />
              {inn1.battingTeamId}
            </span>
            {inn2 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color2 }} />
                {inn2.battingTeamId}
              </span>
            )}
          </div>
        </div>

        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto block" role="img" aria-label="Manhattan runs per over chart">
          {[0, 0.5, 1].map((f) => {
            const y = padT + plotH * (1 - f);
            return (
              <g key={f}>
                <line x1={padL} y1={y} x2={chartW - 14} y2={y} stroke="var(--border)" strokeWidth="1" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="11" fill="var(--text-muted)">
                  {Math.round(maxBar * f)}
                </text>
              </g>
            );
          })}

          {b1.map((bar, i) => {
            const baseX = padL + i * slotW + slotW * 0.16;
            const barW = inn2 ? slotW * 0.31 : slotW * 0.62;
            const h1 = (bar.runs / maxBar) * plotH;
            const y1 = padT + plotH - h1;
            const bar2 = b2[i]!;
            const h2 = (bar2.runs / maxBar) * plotH;
            const y2 = padT + plotH - h2;

            return (
              <g key={bar.over}>
                <rect x={baseX} y={y1} width={barW} height={h1} rx="3" fill={color1}>
                  <title>{`${inn1.battingTeamId} Over ${bar.over}: ${bar.runs} runs, ${bar.wickets} wkt`}</title>
                </rect>
                {bar.wickets > 0 && (
                  <circle cx={baseX + barW / 2} cy={Math.max(8, y1 - 7)} r="4" fill="var(--danger)" />
                )}

                {inn2 && (
                  <>
                    <rect x={baseX + barW + 4} y={y2} width={barW} height={h2} rx="3" fill={color2}>
                      <title>{`${inn2.battingTeamId} Over ${bar2.over}: ${bar2.runs} runs, ${bar2.wickets} wkt`}</title>
                    </rect>
                    {bar2.wickets > 0 && (
                      <circle cx={baseX + barW + 4 + barW / 2} cy={Math.max(8, y2 - 7)} r="4" fill="var(--danger)" />
                    )}
                  </>
                )}

                <text x={padL + i * slotW + slotW / 2} y={chartH - 6} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
                  Ov {bar.over}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* Team Comparison Split Bars */}
      <section className="card p-3 sm:p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs font-bold border-b pb-2" style={{ borderColor: 'var(--border)' }}>
          <span className="truncate" style={{ color: color1 }}>
            <span className="sm:hidden">{inn1.battingTeamId}</span>
            <span className="hidden sm:inline">{inn1.battingTeamName}</span>
          </span>
          <span className="uppercase tracking-wider text-[10px] sm:text-[11px] whitespace-nowrap shrink-0" style={{ color: 'var(--text-muted)' }}>
            Innings Comparison
          </span>
          <span className="truncate text-right" style={{ color: color2 }}>
            <span className="sm:hidden">{inn2 ? inn2.battingTeamId : inn1.bowlingTeamId}</span>
            <span className="hidden sm:inline">{inn2 ? inn2.battingTeamName : inn1.bowlingTeamName}</span>
          </span>
        </div>

        <SplitBar label="Total Runs" leftVal={inn1.runs} rightVal={inn2?.runs ?? 0} leftColor={color1} rightColor={color2} />
        <SplitBar label="Fours (4s)" leftVal={bnd1.fours} rightVal={bnd2.fours} leftColor={color1} rightColor={color2} />
        <SplitBar label="Sixes (6s)" leftVal={bnd1.sixes} rightVal={bnd2.sixes} leftColor={color1} rightColor={color2} />
        <SplitBar label="Dot Balls" leftVal={dots1} rightVal={dots2} leftColor={color1} rightColor={color2} />
        <SplitBar label="Extras" leftVal={inn1.extras.total} rightVal={inn2?.extras.total ?? 0} leftColor={color1} rightColor={color2} />
      </section>
    </div>
  );
}
