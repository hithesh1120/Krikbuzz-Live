import { ArrowRight, Flame, Trophy } from 'lucide-react';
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

  const predTarget = match.predictionTarget;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {/* Top Performers */}
      <button
        type="button"
        onClick={onJumpToScorecard}
        className="card p-3.5 text-left transition-colors hover:border-[var(--border-strong)] flex flex-col justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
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
            <span className="tnum shrink-0 font-bold" style={{ color: 'var(--brand)' }}>
              {topBatter ? `${topBatter.runs}(${topBatter.balls})` : '0(0)'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
            <span className="truncate">{topBowler ? topBowler.name : '—'}</span>
            <span className="tnum shrink-0 font-semibold">
              {topBowler ? `${topBowler.wickets}/${topBowler.runsConceded}` : '0/0'}
            </span>
          </div>
        </div>
      </button>

      {/* Recent Momentum */}
      <div className="card p-3.5 flex flex-col justify-between gap-2">
        <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <Flame className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} aria-hidden="true" />
          Last {recent12.length} {recent12.length === 1 ? 'Ball' : 'Balls'}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-extrabold tnum leading-none" style={{ color: 'var(--text-primary)' }}>
            {last12Runs} <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>runs</span>
          </span>
          <span className="text-xs tnum" style={{ color: 'var(--text-secondary)' }}>
            {last12Wkts} wkt
          </span>
        </div>

        <div className="text-[11px] tnum" style={{ color: 'var(--text-muted)' }}>
          {last12Fours} four{last12Fours === 1 ? '' : 's'} · {last12Sixes} six{last12Sixes === 1 ? '' : 'es'}
        </div>
      </div>

      {/* Quick Predict Shortcut */}
      <button
        type="button"
        onClick={onJumpToPredict}
        className="card p-3.5 text-left transition-colors hover:border-[var(--brand)] flex flex-col justify-between gap-2 cursor-pointer"
        style={
          predTarget
            ? { backgroundColor: 'var(--brand-soft)', borderColor: 'transparent' }
            : undefined
        }
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: predTarget ? 'var(--brand)' : 'var(--text-muted)' }}>
          <span>Next Over Prediction</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </div>

        {predTarget ? (
          <>
            <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Innings {predTarget.innings}, Over {predTarget.over} open
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Pick 0-5, 6-10, or 11+ runs →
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
