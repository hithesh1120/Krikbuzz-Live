import { Flame } from 'lucide-react';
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

  const striker = inn.batters[inn.strikerId];
  const nonStriker = inn.batters[inn.nonStrikerId];
  const bowler = inn.bowlers[inn.bowlerId];
  const needed = inn.target !== null ? Math.max(0, inn.target - inn.runs) : null;
  const ballsLeft = Math.max(0, match.maxOvers * 6 - inn.legalBalls);

  return (
    <section className="surface-card rounded-xl p-4 sm:p-5" aria-label="Live scoreboard">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <TeamBadge teamId={inn.battingTeamId} size={38} />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide truncate">
              {inn.battingTeamName}
            </h1>
            <p className="text-[11px] uppercase tracking-wider truncate" style={{ color: 'var(--text-muted)' }}>
              vs {inn.bowlingTeamName} · Innings {inn.innings} · Cycle {match.currentCycle}
            </p>
          </div>
        </div>

        <span
          className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded border"
          style={{
            borderColor: 'var(--accent-amber)',
            color: 'var(--accent-amber)',
            backgroundColor: 'var(--accent-amber-soft)',
          }}
        >
          Simulated Demo · {match.maxOvers} ov
        </span>
      </div>

      {/* Main score readout — polite live region for screen readers */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div aria-live="polite" aria-atomic="true">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-5xl sm:text-6xl font-extrabold leading-none tabular-nums">
              {inn.runs}/{inn.wickets}
            </span>
            <span className="font-mono-num text-lg sm:text-xl font-semibold" style={{ color: 'var(--text-muted)' }}>
              ({inn.overs}/{match.maxOvers})
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
            <span>
              CRR <strong style={{ color: 'var(--text-primary)' }}>{inn.runRate.toFixed(2)}</strong>
            </span>
            {inn.target !== null && (
              <span>
                TARGET <strong style={{ color: 'var(--accent-amber)' }}>{inn.target}</strong>
              </span>
            )}
            {inn.requiredRunRate !== null && (
              <span>
                RRR <strong style={{ color: 'var(--accent-turf)' }}>{inn.requiredRunRate.toFixed(2)}</strong>
              </span>
            )}
            <span>
              EXT <strong style={{ color: 'var(--text-primary)' }}>{inn.extras.total}</strong>
            </span>
          </div>
        </div>

        {inn.isFreeHit && (
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border"
            style={{
              borderColor: 'var(--accent-amber)',
              backgroundColor: 'var(--accent-amber-soft)',
              color: 'var(--accent-amber)',
            }}
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            FREE HIT
          </div>
        )}
      </div>

      {needed !== null && !inn.completed && (
        <p
          className="mt-3 text-xs font-medium rounded-lg px-3 py-2 border"
          style={{
            backgroundColor: 'var(--accent-turf-soft)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {inn.battingTeamName} need <strong className="font-mono-num">{needed}</strong> run{needed === 1 ? '' : 's'} from{' '}
          <strong className="font-mono-num">{ballsLeft}</strong> legal ball{ballsLeft === 1 ? '' : 's'}.
        </p>
      )}

      {match.state.lastResult && inn.legalBalls === 0 && inn.innings === 1 && (
        <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          Previous cycle result: <strong style={{ color: 'var(--text-primary)' }}>{match.state.lastResult}</strong>
        </p>
      )}

      {/* Crease & Bowler strip */}
      <div
        className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t text-xs"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold truncate">
              {striker?.name ?? 'Striker'} <span style={{ color: 'var(--accent-turf)' }}>*</span>
            </span>
            <span className="font-mono-num shrink-0">
              <strong>{striker?.runs ?? 0}</strong> ({striker?.balls ?? 0})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">{nonStriker?.name ?? 'Non-striker'}</span>
            <span className="font-mono-num shrink-0">
              {nonStriker?.runs ?? 0} ({nonStriker?.balls ?? 0})
            </span>
          </div>
          <div className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
            P&apos;ship: {inn.partnershipRuns} ({inn.partnershipBalls})
          </div>
        </div>

        <div className="flex flex-col justify-between sm:border-l sm:pl-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="uppercase tracking-wider text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Bowling
            </span>
            <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Econ {bowler ? bowler.economy.toFixed(2) : '0.00'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span className="font-semibold truncate">{bowler?.name ?? 'Bowler'}</span>
            <span className="font-mono-num shrink-0">
              <strong>{bowler?.wickets ?? 0}/{bowler?.runsConceded ?? 0}</strong> ({bowler?.overs ?? '0.0'})
            </span>
          </div>
        </div>
      </div>

      {/* 6-box Scorebook Over Strip */}
      <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
        <OverStrip
          overNumber={Math.floor(inn.legalBalls / 6) + 1}
          balls={inn.currentOverBalls}
          overRuns={inn.currentOverRuns}
        />
      </div>
    </section>
  );
}
