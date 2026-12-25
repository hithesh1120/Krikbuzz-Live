import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';
import { ConnectionBadge } from '../../components/ConnectionBadge';
import { TeamBadge } from '../../components/TeamBadge';
import type { ConnectionState } from '../../lib/wsClient';
import { ballBadgeColors, ballBadgeLabel } from './OverStrip';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
  lastBall: BallRecord | null;
  connectionState: ConnectionState;
  lastSeq: number;
  latencyMs?: number | null;
}

export function ScoreboardHero({
  match,
  lastBall,
  connectionState,
  lastSeq,
  latencyMs,
}: ScoreboardHeroProps) {
  const inn1 = match.state.innings1;
  const inn2 = match.state.innings2;
  const activeInn: InningsState = match.currentInnings === 2 && inn2 ? inn2 : inn1;
  const otherTeamId =
    activeInn.innings === 1 ? inn1.bowlingTeamId : inn1.battingTeamId;
  const otherTeamName =
    activeInn.innings === 1 ? inn1.bowlingTeamName : inn1.battingTeamName;

  const needed =
    activeInn.target !== null ? Math.max(0, activeInn.target - activeInn.runs) : null;
  const ballsLeft = Math.max(0, match.maxOvers * 6 - activeInn.legalBalls);
  const projectedScore = Math.max(
    activeInn.runs,
    Math.round(activeInn.runRate * match.maxOvers),
  );

  const situationText = (() => {
    if (needed !== null && !activeInn.completed) {
      const rrrText =
        activeInn.requiredRunRate !== null
          ? ` · RRR ${activeInn.requiredRunRate.toFixed(2)}`
          : '';
      return `Need ${needed} run${needed === 1 ? '' : 's'} from ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}${rrrText}`;
    }
    if (activeInn.completed && activeInn.resultText) return activeInn.resultText;
    if (match.state.lastResult && activeInn.legalBalls === 0 && activeInn.innings === 1) {
      return `Last result: ${match.state.lastResult} · CRR ${activeInn.runRate.toFixed(2)}`;
    }
    return `${activeInn.battingTeamName} elected to bat · CRR ${activeInn.runRate.toFixed(2)}`;
  })();

  const lastBallColors = lastBall ? ballBadgeColors(lastBall) : null;
  const lastBallText = lastBall ? ballBadgeLabel(lastBall) : '—';

  return (
    <section
      aria-label="Match scoreboard"
      style={{ backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-3">
        {/* Top micro-strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2.5"
          style={{ color: 'var(--text-muted)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="sm:hidden">
              <ConnectionBadge state={connectionState} lastSeq={lastSeq} latencyMs={latencyMs} />
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--danger)' }}>
              <span className="w-1.5 h-1.5 rounded-full live-dot" style={{ backgroundColor: 'var(--danger)' }} aria-hidden="true" />
              LIVE
            </span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
              T{match.maxOvers} Match · Innings {match.currentInnings}
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold"
              style={{
                backgroundColor: 'var(--bg-muted)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              Match #{match.currentCycle}
            </span>
          </div>

          {activeInn.isFreeHit && (
            <span
              className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--warning-soft)',
                color: 'var(--warning)',
                border: '1px solid var(--ball-extra-border)',
              }}
            >
              Free Hit
            </span>
          )}
        </div>

        {/* Main 2-column Hero Row */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4" aria-live="polite" aria-atomic="true">
          {/* Left: Teams + Primary Hero Score */}
          <div className="space-y-1.5 min-w-0 flex-1">
            {/* Active batting team row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamBadge teamId={activeInn.battingTeamId} size={32} />
                <span
                  className="text-base sm:text-lg font-bold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeInn.battingTeamName}
                </span>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--brand)' }}
                  title="Currently batting"
                  aria-label="Currently batting"
                />
              </div>

              <div className="flex items-baseline gap-2 shrink-0">
                <span
                  className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none tnum-sans"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeInn.runs}/{activeInn.wickets}
                </span>
                <span className="font-mono text-xs sm:text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                  ({activeInn.overs} ov)
                </span>
              </div>
            </div>

            {/* Secondary team row */}
            <div className="flex items-center gap-2.5 opacity-80">
              <TeamBadge teamId={otherTeamId} size={22} />
              <span className="text-xs sm:text-[13px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                {otherTeamName}
              </span>
              {activeInn.innings === 2 ? (
                <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {inn1.runs}/{inn1.wickets}{' '}
                  <span style={{ color: 'var(--text-muted)' }}>({inn1.overs} ov)</span>
                </span>
              ) : (
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  Yet to bat
                </span>
              )}
            </div>

            {/* Situation line */}
            <div className="text-xs sm:text-[13px] font-semibold pt-0.5" style={{ color: 'var(--brand)' }}>
              {situationText}
            </div>
          </div>

          {/* Right: Sleek Match Context Strip */}
          <div
            className="flex items-center justify-between md:justify-start w-full md:w-auto self-stretch md:self-center rounded-xl border px-2.5 sm:px-4 py-2 sm:py-2.5 divide-x md:shrink-0"
            style={{
              backgroundColor: 'var(--bg-muted)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="pr-2.5 sm:pr-5 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                CRR
              </div>
              <div className="font-mono text-base sm:text-lg font-semibold leading-tight mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {activeInn.runRate.toFixed(2)}
              </div>
            </div>

            <div className="px-2.5 sm:px-5 min-w-0" style={{ borderColor: 'var(--border)' }}>
              <div className="text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                {activeInn.target !== null ? 'TARGET' : 'PROJ SCORE'}
              </div>
              <div className="font-mono text-base sm:text-lg font-semibold leading-tight mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {activeInn.target !== null ? activeInn.target : projectedScore}
              </div>
            </div>

            <div className="pl-2.5 sm:pl-5 flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                  LAST BALL
                </div>
                <div className="text-[11px] font-mono leading-tight mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {lastBall ? `${lastBall.overNumber - 1}.${lastBall.ballInOver}` : '—'}
                </div>
              </div>
              <span
                key={lastBall?.seq ?? 'none'}
                className={`last-ball-pop min-w-[36px] sm:min-w-[40px] h-9 sm:h-10 px-1.5 sm:px-2 rounded-lg inline-flex items-center justify-center font-mono text-xs sm:text-sm font-bold leading-none shrink-0`}
                style={
                  lastBallColors
                    ? {
                        backgroundColor: lastBallColors.bg,
                        color: lastBallColors.fg,
                        border: `1px solid ${lastBallColors.border}`,
                      }
                    : {
                        backgroundColor: 'var(--bg-card)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border)',
                      }
                }
                aria-label={`Last ball outcome ${lastBallText}`}
              >
                {lastBallText}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
