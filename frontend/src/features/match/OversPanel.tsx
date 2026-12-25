import type { BallRecord } from '@krikbuzz/shared';
import { ballBadgeColors, ballBadgeLabel } from '../scoreboard/OverStrip';

interface OversPanelProps {
  balls: BallRecord[];
  cycleNumber: number;
}

interface OverSummary {
  key: string;
  innings: 1 | 2;
  teamId: string;
  overNumber: number;
  bowlerName: string;
  runs: number;
  wickets: number;
  scoreAfter: string;
  balls: BallRecord[];
}

export function OversPanel({ balls, cycleNumber }: OversPanelProps) {
  const map = new Map<string, OverSummary>();
  for (const ball of balls) {
    if (ball.cycleNumber !== cycleNumber) continue;
    const key = `${ball.innings}-${ball.overNumber}`;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        innings: ball.innings,
        teamId: ball.scoreSnapshot.battingTeamId,
        overNumber: ball.overNumber,
        bowlerName: ball.bowlerName,
        runs: 0,
        wickets: 0,
        scoreAfter: '',
        balls: [],
      };
      map.set(key, row);
    }
    row.runs += ball.totalRuns;
    if (ball.isWicket) row.wickets += 1;
    row.scoreAfter = `${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`;
    row.balls.push(ball);
  }

  const rows = [...map.values()].sort(
    (a, b) => b.innings - a.innings || b.overNumber - a.overNumber,
  );

  return (
    <div className="card overflow-hidden">
      <div
        className="px-3 sm:px-4 py-2.5 border-b text-xs font-bold uppercase tracking-wider"
        style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
      >
        Over-by-Over · Match #{cycleNumber}
      </div>

      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          No overs recorded yet in this cycle.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {rows.map((row) => (
            <li
              key={row.key}
              className="px-3 sm:px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="order-1 flex items-center gap-3 min-w-0 sm:w-44 shrink-0">
                <div className="w-14 shrink-0">
                  <div className="text-xs font-bold tnum">Ov {row.overNumber}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {row.teamId} · I{row.innings}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{row.bowlerName}</div>
                  <div className="text-[11px] tnum" style={{ color: 'var(--text-muted)' }}>
                    {row.runs} run{row.runs === 1 ? '' : 's'}{row.wickets > 0 ? ` · ${row.wickets} wkt` : ''}
                  </div>
                </div>
              </div>

              <div className="order-3 sm:order-2 w-full sm:w-auto flex flex-wrap items-center gap-1.5 sm:flex-1">
                {row.balls.map((b) => {
                  const c = ballBadgeColors(b);
                  const lbl = ballBadgeLabel(b);
                  return (
                      <span
                        key={b.seq}
                        className={`h-6 ${lbl.length >= 2 ? 'px-1.5 min-w-[24px] rounded-md' : 'w-6 rounded-full'} inline-flex items-center justify-center font-mono text-[11px] font-bold leading-none`}
                        style={{ backgroundColor: c.bg, color: c.fg, border: `1px solid ${c.border}` }}
                        title={b.commentaryText}
                      >
                      {lbl}
                    </span>
                  );
                })}
              </div>

              <div className="order-2 sm:order-3 tnum text-sm font-bold shrink-0 sm:text-right">
                {row.scoreAfter}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
