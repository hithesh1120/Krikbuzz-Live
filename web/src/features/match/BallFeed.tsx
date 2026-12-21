import type { BallRecord, InningsSummaryRecord } from '@krikbuzz/shared';
import { ballBadgeColors, ballBadgeLabel } from '../scoreboard/OverStrip';

interface BallFeedProps {
  balls: BallRecord[];
  summaries: InningsSummaryRecord[];
  cycleNumber: number;
}

interface OverGroup {
  key: string;
  innings: 1 | 2;
  overNumber: number;
  teamId: string;
  bowlerName: string;
  balls: BallRecord[];
  runs: number;
  wickets: number;
  completed: boolean;
  endScore: string;
}

function groupByOver(balls: BallRecord[], cycleNumber: number): OverGroup[] {
  const map = new Map<string, OverGroup>();
  for (const ball of balls) {
    if (ball.cycleNumber !== cycleNumber) continue;
    const key = `${ball.innings}-${ball.overNumber}`;
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        innings: ball.innings,
        overNumber: ball.overNumber,
        teamId: ball.scoreSnapshot.battingTeamId,
        bowlerName: ball.bowlerName,
        balls: [],
        runs: 0,
        wickets: 0,
        completed: false,
        endScore: `${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`,
      };
      map.set(key, g);
    }
    g.balls.push(ball);
    g.runs += ball.totalRuns;
    if (ball.isWicket) g.wickets += 1;
    if (ball.ballInOver === 6 && ball.isLegal) g.completed = true;
    g.endScore = `${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`;
  }

  return [...map.values()].sort(
    (a, b) => b.innings - a.innings || b.overNumber - a.overNumber,
  );
}

export function BallFeed({ balls, summaries, cycleNumber }: BallFeedProps) {
  const groups = groupByOver(balls, cycleNumber);
  const anyAi = balls.some((b) => b.cycleNumber === cycleNumber && b.commentarySource === 'ai');

  return (
    <div className="space-y-4">
      {summaries.map((sum) => (
        <aside
          key={`${sum.cycleNumber}-${sum.innings}`}
          className="card p-4"
          style={{ borderLeft: '3px solid var(--brand)' }}
          aria-label={`Innings ${sum.innings} summary`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <h3 className="text-sm font-bold">Innings {sum.innings} Summary</h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {sum.source === 'ai' ? 'AI-polished · verified stats' : 'Match summary'}
            </span>
          </div>
          <p className="text-[13px] font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
            {sum.summaryText}
          </p>
          <ul className="space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {sum.highlights.map((h, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-bold tnum" style={{ color: 'var(--brand)' }}>·</span>
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </aside>
      ))}

      <div className="card overflow-hidden">
        <div
          className="px-4 py-2.5 flex items-center justify-between border-b"
          style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Commentary
          </h2>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {anyAi ? 'AI + Template' : 'Automated template commentary'}
          </span>
        </div>

        {groups.length === 0 ? (
          <p className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Waiting for the first delivery of Cycle {cycleNumber}…
          </p>
        ) : (
          <div>
            {groups.map((group) => (
              <div key={group.key}>
                {/* Over summary divider */}
                <div
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b text-xs"
                  style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-[12px]" style={{ color: 'var(--text-primary)' }}>
                      {group.completed ? `END OF OVER ${group.overNumber}` : `OVER ${group.overNumber}`}
                    </span>
                    <span className="tnum px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                      {group.runs} run{group.runs === 1 ? '' : 's'}{group.wickets > 0 ? `, ${group.wickets} wkt` : ''}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {group.bowlerName}
                    </span>
                  </div>
                  <div className="tnum font-bold" style={{ color: 'var(--text-primary)' }}>
                    {group.teamId} {group.endScore}
                  </div>
                </div>

                {/* Deliveries newest first */}
                <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {[...group.balls].reverse().map((ball) => {
                    const colors = ballBadgeColors(ball);
                    const lbl = ballBadgeLabel(ball);
                    const isWideBadge = lbl.length > 2;
                    return (
                      <li
                        key={ball.seq}
                        className="px-4 py-3 flex items-start gap-3 transition-colors"
                        style={{
                          borderColor: 'var(--border)',
                          backgroundColor: ball.isWicket
                            ? 'var(--danger-soft)'
                            : undefined,
                        }}
                      >
                        <div className="flex items-center gap-2.5 shrink-0 pt-0.5 w-[68px]">
                          <span className="tnum text-xs font-semibold w-6 text-right" style={{ color: 'var(--text-muted)' }}>
                            {ball.overNumber - 1}.{ball.ballInOver}
                          </span>
                          <span
                            className={`h-7 ${isWideBadge ? 'px-1.5 rounded-full' : 'w-7 rounded-full'} inline-flex items-center justify-center tnum text-[11px] font-bold shrink-0`}
                            style={{ backgroundColor: colors.bg, color: colors.fg }}
                          >
                            {lbl}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {ball.bowlerName} to {ball.strikerName},{' '}
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {ball.commentaryText}
                          </span>
                          <div className="mt-0.5 text-[11px] tnum flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                            <span>{ball.scoreSnapshot.battingTeamId} {ball.scoreSnapshot.runs}/{ball.scoreSnapshot.wickets}</span>
                            {ball.commentarySource === 'ai' && (
                              <span className="font-semibold" style={{ color: 'var(--brand)' }}>AI</span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
