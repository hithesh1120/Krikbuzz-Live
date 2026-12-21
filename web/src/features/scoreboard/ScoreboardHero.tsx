import type { InningsState, MatchSnapshot } from '@krikbuzz/shared';
import { TeamBadge } from '../../components/TeamBadge';
import { OverStrip } from './OverStrip';

interface ScoreboardHeroProps {
  match: MatchSnapshot;
}

export function ScoreboardHero({ match }: ScoreboardHeroProps) {
  const inn: InningsState =
    match.currentInnings === 2 && match.state.innings2
      ? match.state.innings2
      : match.state.innings1;

  const firstInn = match.currentInnings === 2 ? match.state.innings1 : null;
  const striker = inn.batters[inn.strikerId];
  const nonStriker = inn.batters[inn.nonStrikerId];
  const bowler = inn.bowlers[inn.bowlerId];
  const needed = inn.target !== null ? Math.max(0, inn.target - inn.runs) : null;
  const ballsLeft = Math.max(0, match.maxOvers * 6 - inn.legalBalls);
  const currentOverNum = Math.floor(inn.legalBalls / 6) + 1;

  const strikerSr =
    striker && striker.balls > 0 ? ((striker.runs / striker.balls) * 100).toFixed(1) : '0.0';
  const nonStrikerSr =
    nonStriker && nonStriker.balls > 0
      ? ((nonStriker.runs / nonStriker.balls) * 100).toFixed(1)
      : '0.0';

  const situationLine = (() => {
    if (needed !== null && !inn.completed) {
      return `${inn.battingTeamName} need ${needed} run${needed === 1 ? '' : 's'} from ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
    }
    if (inn.completed && inn.resultText) return inn.resultText;
    if (match.state.lastResult && inn.legalBalls === 0 && inn.innings === 1) {
      return `Previous cycle: ${match.state.lastResult}`;
    }
    return `${inn.battingTeamName} batting first · ${match.maxOvers}-over simulated exhibition`;
  })();

  return (
    <section
      aria-label="Live scoreboard"
      style={{ backgroundColor: 'var(--bg-band)', color: 'var(--text-band)' }}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-4 pb-4">
        {/* Match context row */}
        <div
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs pb-3 border-b"
          style={{ borderColor: 'var(--border-band)', color: 'var(--text-band-muted)' }}
        >
          <span>
            Simulated Demo Match · {match.maxOvers} overs per side · Cycle {match.currentCycle} · Innings {inn.innings}
          </span>
          {inn.isFreeHit && (
            <span
              className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-sm"
              style={{ backgroundColor: 'var(--accent-band-gold)', color: '#1a1408' }}
            >
              FREE HIT
            </span>
          )}
        </div>

        {/* Scores row */}
        <div className="mt-3 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0" aria-live="polite" aria-atomic="true">
            {/* Completed 1st innings compact line when chasing */}
            {firstInn && (
              <div
                className="flex items-center gap-2 text-xs sm:text-sm mb-1.5"
                style={{ color: 'var(--text-band-muted)' }}
              >
                <TeamBadge teamId={firstInn.battingTeamId} size={20} />
                <span className="font-medium">{firstInn.battingTeamName}</span>
                <span className="font-mono-num font-medium" style={{ color: 'var(--text-band)' }}>
                  {firstInn.runs}/{firstInn.wickets}
                </span>
                <span className="font-mono-num text-xs">({firstInn.overs} ov)</span>
              </div>
            )}

            {/* Active batting team score */}
            <div className="flex items-center gap-3 flex-wrap">
              <TeamBadge teamId={inn.battingTeamId} size={32} />
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide">
                  {inn.battingTeamName}
                </span>
                <span className="font-display text-5xl sm:text-6xl font-bold leading-none tabular-nums">
                  {inn.runs}/{inn.wickets}
                </span>
                <span
                  className="font-mono-num text-base sm:text-lg"
                  style={{ color: 'var(--text-band-muted)' }}
                >
                  ({inn.overs}/{match.maxOvers})
                </span>
              </div>
            </div>

            <p className="mt-2 text-sm font-medium" style={{ color: 'var(--accent-band-gold)' }}>
              {situationLine}
            </p>
          </div>

          {/* Right metrics cluster */}
          <div className="flex flex-wrap sm:flex-col sm:items-end gap-x-5 gap-y-1 text-xs font-mono-num shrink-0">
            <div>
              <span style={{ color: 'var(--text-band-muted)' }}>CRR </span>
              <strong className="text-sm">{inn.runRate.toFixed(2)}</strong>
            </div>
            {inn.requiredRunRate !== null && (
              <div>
                <span style={{ color: 'var(--text-band-muted)' }}>RRR </span>
                <strong className="text-sm" style={{ color: 'var(--accent-band-gold)' }}>
                  {inn.requiredRunRate.toFixed(2)}
                </strong>
              </div>
            )}
            {inn.target !== null && (
              <div>
                <span style={{ color: 'var(--text-band-muted)' }}>Target </span>
                <strong className="text-sm">{inn.target}</strong>
              </div>
            )}
            <div>
              <span style={{ color: 'var(--text-band-muted)' }}>Extras </span>
              <span>{inn.extras.total}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-band: Batters, Bowler & Current Over strip */}
      <div style={{ backgroundColor: 'var(--bg-band-deep)', borderTop: '1px solid var(--border-band)' }}>
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Crease & bowler figures */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold">{striker?.name ?? 'Striker'}*</span>
              <span className="font-mono-num font-semibold" style={{ color: 'var(--accent-band-gold)' }}>
                {striker?.runs ?? 0}({striker?.balls ?? 0})
              </span>
              <span className="hidden sm:inline font-mono-num text-[11px]" style={{ color: 'var(--text-band-muted)' }}>
                SR {strikerSr}
              </span>
            </div>

            <div className="flex items-center gap-1.5" style={{ color: 'var(--text-band-muted)' }}>
              <span>{nonStriker?.name ?? 'Non-striker'}</span>
              <span className="font-mono-num" style={{ color: 'var(--text-band)' }}>
                {nonStriker?.runs ?? 0}({nonStriker?.balls ?? 0})
              </span>
              <span className="hidden sm:inline font-mono-num text-[11px]">
                SR {nonStrikerSr}
              </span>
            </div>

            <span className="hidden md:inline" style={{ color: 'var(--border-band)' }}>|</span>

            <div className="flex items-center gap-1.5">
              <span style={{ color: 'var(--text-band-muted)' }}>Bowl:</span>
              <span className="font-semibold">{bowler?.name ?? 'Bowler'}</span>
              <span className="font-mono-num">
                {bowler?.wickets ?? 0}/{bowler?.runsConceded ?? 0} ({bowler?.overs ?? '0.0'})
              </span>
            </div>

            <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-band-muted)' }}>
              P&apos;ship {inn.partnershipRuns}({inn.partnershipBalls})
            </span>
          </div>

          <OverStrip
            overNumber={currentOverNum}
            balls={inn.currentOverBalls}
            overRuns={inn.currentOverRuns}
            inverted
          />
        </div>
      </div>
    </section>
  );
}
