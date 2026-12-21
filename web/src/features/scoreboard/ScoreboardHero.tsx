import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';
import { ConnectionBadge } from '../../components/ConnectionBadge';
import { TeamBadge } from '../../components/TeamBadge';
import type { ConnectionState } from '../../lib/wsClient';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  lastBall: BallRecord | null;
  connectionState: ConnectionState;
  lastSeq: number;
}

function getFlashBanner(ball: BallRecord | null): { text: string; bg: string; color: string } | null {
  if (!ball) return null;
  if (ball.isWicket) return { text: 'WICKET', bg: 'var(--ball-wkt-bg)', color: 'var(--ball-wkt-fg)' };
  if (ball.runsOffBat === 6) return { text: 'SIX', bg: 'var(--ball-six-bg)', color: 'var(--ball-six-fg)' };
  if (ball.runsOffBat === 4) return { text: 'FOUR', bg: 'var(--ball-four-bg)', color: 'var(--ball-four-fg)' };
  return null;
}

export function ScoreboardHero({ match, lastBall, connectionState, lastSeq }: ScoreboardHeroProps) {
  const inn1 = match.state.innings1;
  const inn2 = match.state.innings2;
  const activeInn: InningsState = match.currentInnings === 2 && inn2 ? inn2 : inn1;
  const chasingTeamId = inn2?.battingTeamId ?? inn1.bowlingTeamId;
  const chasingTeamName = inn2?.battingTeamName ?? inn1.bowlingTeamName;

  const needed = activeInn.target !== null ? Math.max(0, activeInn.target - activeInn.runs) : null;
  const ballsLeft = Math.max(0, match.maxOvers * 6 - activeInn.legalBalls);
  const flash = getFlashBanner(lastBall);

  const statusText = (() => {
    if (needed !== null && !activeInn.completed) {
      return `${activeInn.battingTeamName} need ${needed} run${needed === 1 ? '' : 's'} in ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
    }
    if (activeInn.completed && activeInn.resultText) return activeInn.resultText;
    if (match.state.lastResult && activeInn.legalBalls === 0 && activeInn.innings === 1) {
      return `Last result: ${match.state.lastResult}`;
    }
    return `${activeInn.battingTeamName} elected to bat · Simulated ${match.maxOvers}-over match`;
  })();

  return (
    <section
      aria-label="Match scoreboard"
      style={{ backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 pb-3.5">
        {/* Match meta line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="sm:hidden">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} />
            </span>
            <span className="hidden sm:inline font-semibold" style={{ color: 'var(--danger)' }}>
              ● LIVE
            </span>
            <span>·</span>
            <span>Simulated {match.maxOvers}-Over Match</span>
            <span>·</span>
            <span>Cycle {match.currentCycle}</span>
          </div>

          <div className="flex items-center gap-2">
            {activeInn.isFreeHit && (
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}
              >
                Free Hit
              </span>
            )}
            {flash && (
              <span
                key={lastBall?.seq}
                className="flash-pill text-[11px] font-extrabold tracking-wide px-2.5 py-0.5 rounded-full"
                style={{ backgroundColor: flash.bg, color: flash.color }}
              >
                {flash.text}
              </span>
            )}
          </div>
        </div>

        {/* Team Scores Stack (clean Cricbuzz / ESPNcricinfo alignment) */}
        <div className="space-y-2.5 max-w-2xl" aria-live="polite" aria-atomic="true">
          {/* Team batting first */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <TeamBadge teamId={inn1.battingTeamId} size={30} />
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-[15px] sm:text-base truncate"
                  style={{
                    fontWeight: activeInn.innings === 1 ? 700 : 500,
                    color: activeInn.innings === 1 ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {inn1.battingTeamName}
                </span>
                {activeInn.innings === 1 && (
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} aria-label="Currently batting" />
                )}
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 shrink-0 tnum">
              <span
                className="text-xl sm:text-2xl leading-none"
                style={{
                  fontWeight: activeInn.innings === 1 ? 800 : 600,
                  color: activeInn.innings === 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {inn1.runs}/{inn1.wickets}
              </span>
              <span className="text-xs sm:text-[13px]" style={{ color: 'var(--text-muted)' }}>
                ({inn1.overs})
              </span>
            </div>
          </div>

          {/* Team batting second */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <TeamBadge teamId={chasingTeamId} size={30} />
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-[15px] sm:text-base truncate"
                  style={{
                    fontWeight: activeInn.innings === 2 ? 700 : 500,
                    color: activeInn.innings === 2 ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {chasingTeamName}
                </span>
                {activeInn.innings === 2 && (
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--brand)' }} aria-label="Currently batting" />
                )}
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 shrink-0 tnum">
              {inn2 ? (
                <>
                  <span
                    className="text-xl sm:text-2xl leading-none"
                    style={{
                      fontWeight: activeInn.innings === 2 ? 800 : 600,
                      color: activeInn.innings === 2 ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {inn2.runs}/{inn2.wickets}
                  </span>
                  <span className="text-xs sm:text-[13px]" style={{ color: 'var(--text-muted)' }}>
                    ({inn2.overs})
                  </span>
                </>
              ) : (
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Yet to bat
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Situation + compact metrics line */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          <span className="font-semibold" style={{ color: 'var(--brand)' }}>
            {statusText}
          </span>
          <span className="tnum text-xs" style={{ color: 'var(--text-muted)' }}>
            CRR: <strong style={{ color: 'var(--text-secondary)' }}>{activeInn.runRate.toFixed(2)}</strong>
          </span>
          {activeInn.requiredRunRate !== null && (
            <span className="tnum text-xs" style={{ color: 'var(--text-muted)' }}>
              RRR: <strong style={{ color: 'var(--text-secondary)' }}>{activeInn.requiredRunRate.toFixed(2)}</strong>
            </span>
          )}
          {activeInn.target !== null && (
            <span className="tnum text-xs" style={{ color: 'var(--text-muted)' }}>
              Target: <strong style={{ color: 'var(--text-secondary)' }}>{activeInn.target}</strong>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
