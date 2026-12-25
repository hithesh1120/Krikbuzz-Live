import { ArrowRight, Flame, Gauge, Trophy } from 'lucide-react';
import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';

interface MatchHighlightsStripProps {
  match: MatchSnapshot;
  balls: BallRecord[];
  onJumpToScorecard: () => void;
  onJumpToPredict: () => void;
}

export function MatchHighlightsStrip({
  match,
  balls,
  onJumpToScorecard,
  onJumpToPredict,
}: MatchHighlightsStripProps) {
  const activeInn: InningsState =
    match.currentInnings === 2 && match.state.innings2
      ? match.state.innings2
      : match.state.innings1;

  const batters = Object.values(activeInn.batters).sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls,
  );
  const bowlers = Object.values(activeInn.bowlers).sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  );
  const topBatter = batters[0];
  const topBowler = bowlers[0];

  const recent12 = balls
    .filter((b) => b.cycleNumber === match.currentCycle && b.innings === activeInn.innings)
    .slice(-12);
  const last12Runs = recent12.reduce((sum, b) => sum + b.totalRuns, 0);
  const last12Wkts = recent12.filter((b) => b.isWicket).length;
  const last12Fours = recent12.filter((b) => b.runsOffBat === 4).length;
  const last12Sixes = recent12.filter((b) => b.runsOffBat === 6).length;

  const remainingOvers = Math.max(0, match.maxOvers - activeInn.legalBalls / 6);
  const projectedCrr = Math.max(
    activeInn.runs,
    Math.round(activeInn.runs + remainingOvers * activeInn.runRate),
  );
  const projectedPlus2 = Math.max(
    projectedCrr,
    Math.round(activeInn.runs + remainingOvers * (activeInn.runRate + 2)),
  );
  const needed =
    activeInn.target !== null ? Math.max(0, activeInn.target - activeInn.runs) : null;
  const ballsLeft = Math.max(0, match.maxOvers * 6 - activeInn.legalBalls);

  const momentumPct = Math.min(100, Math.round((last12Runs / Math.max(18, recent12.length * 2.4)) * 100));
  const predTarget = match.predictionTarget;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {/* Card 1: Key Performers */}
      <button
        type="button"
        onClick={onJumpToScorecard}
        className="card p-3 text-left transition-colors hover:border-[var(--border-strong)] flex flex-col justify-between gap-2 cursor-pointer min-w-0"
      >
        <div
          className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} aria-hidden="true" />
            Key Performers
          </span>
          <ArrowRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
              {topBatter ? topBatter.name : '—'}
            </span>
            <span className="font-mono shrink-0 font-semibold" style={{ color: 'var(--brand)' }}>
              {topBatter ? `${topBatter.runs}(${topBatter.balls})` : '0(0)'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
            <span className="truncate">{topBowler ? topBowler.name : '—'}</span>
            <span className="font-mono shrink-0 font-medium">
              {topBowler ? `${topBowler.wickets}/${topBowler.runsConceded} (${topBowler.overs})` : '0/0 (0.0)'}
            </span>
          </div>
        </div>
      </button>

      {/* Card 2: Last 12 Balls */}
      <div className="card p-3 flex flex-col justify-between gap-1.5 min-w-0">
        <div
          className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          <Flame className="w-3.5 h-3.5" style={{ color: 'var(--ball-six-bg)' }} aria-hidden="true" />
          Last {recent12.length} {recent12.length === 1 ? 'Ball' : 'Balls'}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-2xl font-extrabold leading-none tnum-sans" style={{ color: 'var(--text-primary)' }}>
            {last12Runs}{' '}
            <span className="font-sans text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              runs
            </span>
          </span>
          <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
            {last12Wkts} wkt
          </span>
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-muted)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${momentumPct}%`, backgroundColor: last12Wkts > 0 ? 'var(--ball-wkt-bg)' : 'var(--brand)' }}
            />
          </div>
          <div className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {last12Fours} four{last12Fours === 1 ? '' : 's'} · {last12Sixes} six{last12Sixes === 1 ? '' : 'es'}
          </div>
        </div>
      </div>

      {/* Card 3 Desktop (lg+): Projected / Run Rate Pulse — avoids duplicating sidebar Predict widget */}
      <div className="hidden lg:flex card p-3 flex-col justify-between gap-1.5">
        <div
          className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          <Gauge className="w-3.5 h-3.5" style={{ color: 'var(--ball-four-accent)' }} aria-hidden="true" />
          {needed !== null ? 'Chase Pulse' : 'Run Rate Pulse'}
        </div>

        {needed !== null ? (
          <>
            <div className="font-display text-2xl font-extrabold leading-none tnum-sans" style={{ color: 'var(--text-primary)' }}>
              {needed}{' '}
              <span className="font-sans text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                off {ballsLeft}b
              </span>
            </div>
            <div className="font-mono text-[11px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span>RRR {activeInn.requiredRunRate !== null ? activeInn.requiredRunRate.toFixed(2) : '—'}</span>
              <span>Target {activeInn.target}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-extrabold leading-none tnum-sans" style={{ color: 'var(--text-primary)' }}>
                {projectedCrr}{' '}
                <span className="font-sans text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  @ CRR
                </span>
              </span>
              <span className="font-mono text-xs font-semibold" style={{ color: 'var(--brand)' }}>
                {projectedPlus2} (+2)
              </span>
            </div>
            <div className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              CRR {activeInn.runRate.toFixed(2)} · {ballsLeft}b remaining
            </div>
          </>
        )}
      </div>

      {/* Card 3 Mobile (< lg): Quick-jump Prediction card */}
      <button
        type="button"
        onClick={onJumpToPredict}
        className="lg:hidden card p-3 text-left transition-colors hover:border-[var(--brand)] flex flex-col justify-between gap-1.5 cursor-pointer min-w-0"
        style={
          predTarget
            ? { backgroundColor: 'var(--brand-soft)', borderColor: 'rgba(16, 185, 129, 0.35)' }
            : undefined
        }
      >
        <div
          className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: predTarget ? 'var(--brand)' : 'var(--text-muted)' }}
        >
          <span>Next Over Prediction</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </div>

        {predTarget ? (
          <>
            <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Over {predTarget.over} Open (Inn {predTarget.innings})
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Pick 0–5, 6–10, or 11+ runs →
            </div>
          </>
        ) : (
          <>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Waiting for next innings
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              View predictions &amp; history
            </div>
          </>
        )}
      </button>
    </div>
  );
}
