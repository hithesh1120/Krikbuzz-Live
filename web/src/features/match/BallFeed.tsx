import type { BallRecord, InningsSummaryRecord } from '@krikbuzz/shared';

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
  balls: BallRecord[];
  runs: number;
  wickets: number;
  completed: boolean;
  endScore: string;
}

function outcomeChip(ball: BallRecord): { text: string; bg: string; color: string; border: string } {
  if (ball.isWicket) {
    return { text: 'W', bg: 'var(--accent-crimson)', color: '#ffffff', border: 'var(--accent-crimson)' };
  }
  if (ball.runsOffBat === 6) {
    return { text: '6', bg: 'var(--accent-ochre)', color: '#ffffff', border: 'var(--accent-ochre)' };
  }
  if (ball.runsOffBat === 4) {
    return { text: '4', bg: 'var(--accent-ochre-soft)', color: 'var(--accent-ochre)', border: 'var(--accent-ochre)' };
  }
  if (ball.extraType === 'WD') {
    return { text: 'WD', bg: 'var(--bg-subtle)', color: 'var(--text-primary)', border: 'var(--border-strong)' };
  }
  if (ball.extraType === 'NB') {
    return { text: 'NB', bg: 'var(--bg-subtle)', color: 'var(--text-primary)', border: 'var(--border-strong)' };
  }
  if (ball.extraType) {
    return {
      text: `${ball.runsExtras}${ball.extraType}`,
      bg: 'var(--bg-subtle)',
      color: 'var(--text-secondary)',
      border: 'var(--border-hairline)',
    };
  }
  if (ball.totalRuns === 0) {
    return { text: '·', bg: 'transparent', color: 'var(--text-muted)', border: 'var(--border-hairline)' };
  }
  return {
    text: String(ball.totalRuns),
    bg: 'var(--bg-surface)',
    color: 'var(--text-primary)',
    border: 'var(--border-strong)',
  };
}

function groupByOver(balls: BallRecord[], cycleNumber: number): OverGroup[] {
  const groups = new Map<string, OverGroup>();
  for (const ball of balls) {
    if (ball.cycleNumber !== cycleNumber) continue;
    const key = `${ball.innings}-${ball.overNumber}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        innings: ball.innings,
        overNumber: ball.overNumber,
        teamId: ball.scoreSnapshot.battingTeamId,
        balls: [],
        runs: 0,
        wickets: 0,
        completed: false,
        endScore: `${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`,
      };
      groups.set(key, g);
    }
    g.balls.push(ball);
    g.runs += ball.totalRuns;
    if (ball.isWicket) g.wickets += 1;
    if (ball.ballInOver === 6 && ball.isLegal) g.completed = true;
    g.endScore = `${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`;
  }

  return [...groups.values()].sort(
    (a, b) => b.innings - a.innings || b.overNumber - a.overNumber,
  );
}

export function BallFeed({ balls, summaries, cycleNumber }: BallFeedProps) {
  const groups = groupByOver(balls, cycleNumber);
  const hasAnyAiLine = balls.some((b) => b.cycleNumber === cycleNumber && b.commentarySource === 'ai');

  return (
    <div className="space-y-4">
      {/* Innings summary editorial callouts */}
      {summaries.map((sum) => (
        <aside
          key={`${sum.cycleNumber}-${sum.innings}`}
          className="pl-4 py-3 border-l-2"
          style={{ borderColor: 'var(--accent-forest)', backgroundColor: 'var(--bg-subtle)' }}
          aria-label={`Innings ${sum.innings} summary`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold">
              Innings {sum.innings} wrap
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {sum.source === 'ai' ? 'AI wording · verified stats' : 'Summary generated from match data'}
            </span>
          </div>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {sum.summaryText}
          </p>
          <ul className="mt-2 space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            {sum.highlights.map((h, i) => (
              <li key={i}>— {h}</li>
            ))}
          </ul>
        </aside>
      ))}

      {groups.length === 0 ? (
        <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Waiting for the opening delivery of Cycle {cycleNumber}…
        </p>
      ) : (
        <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
          {groups.map((group) => {
            const reversedBalls = [...group.balls].reverse();
            return (
              <section key={group.key} className="pb-4 pt-3 first:pt-0" style={{ borderColor: 'var(--border-hairline)' }}>
                {/* Over summary header bar */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs mb-1"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="font-semibold">
                    {group.completed ? `End of over ${group.overNumber}` : `Over ${group.overNumber} in progress`}
                    <span className="font-normal ml-2" style={{ color: 'var(--text-muted)' }}>
                      Innings {group.innings} · {group.teamId}
                    </span>
                  </div>
                  <div className="font-mono-num flex items-center gap-3">
                    <span>
                      {group.runs} run{group.runs === 1 ? '' : 's'}
                      {group.wickets > 0 ? `, ${group.wickets} wkt` : ''}
                    </span>
                    <strong style={{ color: 'var(--accent-forest)' }}>
                      {group.teamId} {group.endScore}
                    </strong>
                  </div>
                </div>

                {/* Deliveries in this over (newest first) */}
                <ul className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {reversedBalls.map((ball) => {
                    const chip = outcomeChip(ball);
                    const accentBorder = ball.isWicket
                      ? 'var(--accent-crimson)'
                      : ball.runsOffBat === 6 || ball.runsOffBat === 4
                        ? 'var(--accent-ochre)'
                        : 'transparent';

                    return (
                      <li
                        key={ball.seq}
                        className="py-2.5 pl-3 pr-2 flex items-start gap-3 border-l-2"
                        style={{ borderLeftColor: accentBorder, borderBottomColor: 'var(--border-hairline)' }}
                      >
                        <div className="w-11 shrink-0 flex flex-col items-center pt-0.5">
                          <span className="font-mono-num text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {ball.overNumber - 1}.{ball.ballInOver}
                          </span>
                          <span
                            className="mt-1 w-7 h-7 rounded-sm flex items-center justify-center font-mono-num text-[11px] font-semibold border"
                            style={{ backgroundColor: chip.bg, color: chip.color, borderColor: chip.border }}
                          >
                            {chip.text}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                            <strong className="font-semibold">
                              {ball.bowlerName} to {ball.strikerName}
                            </strong>
                            {' — '}
                            <span style={{ color: 'var(--text-secondary)' }}>{ball.commentaryText}</span>
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            <span>Score {ball.scoreSnapshot.runs}/{ball.scoreSnapshot.wickets}</span>
                            {ball.commentarySource === 'ai' && (
                              <span style={{ color: 'var(--accent-forest)' }}>AI commentary</span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {groups.length > 0 && (
        <p className="text-[11px] pt-2 border-t" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
          {hasAnyAiLine
            ? 'Lines marked "AI commentary" were enhanced asynchronously; unmarked lines are deterministic templates.'
            : 'Commentary is currently using deterministic match templates (no live AI key configured).'}
        </p>
      )}
    </div>
  );
}
