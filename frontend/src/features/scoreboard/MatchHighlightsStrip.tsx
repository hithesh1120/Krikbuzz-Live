import { ArrowRight, Flame, Trophy } from 'lucide-react';
import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';

interface MatchHighlightsStripProps {
  match: MatchSnapshot;
  balls: BallRecord[];
  onJumpToScorecard: () => void;
  onJumpToPredict: () => void;
}

function buildRunRateSeries(balls: BallRecord[], cycle: number, innings: 1 | 2): number[] {
  const byOver = new Map<number, number>();
  for (const b of balls) {
    if (b.cycleNumber !== cycle || b.innings !== innings) continue;
    byOver.set(b.overNumber, (byOver.get(b.overNumber) ?? 0) + b.totalRuns);
  }
  const overs = [...byOver.keys()].sort((a, b) => a - b);
  if (overs.length < 2) return [];
  let cum = 0;
  return overs.map((ov) => {
    cum += byOver.get(ov)!;
    return cum / ov;
  });
}

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 64;
  const h = 26;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.5, max - min);
  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path d={points} fill="none" stroke="var(--live-green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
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

  const rrSeries = buildRunRateSeries(balls, match.currentCycle, activeInn.innings);
  const predTarget = match.predictionTarget;

  return (
    <section aria-label="Match telemetry" className="space-y-2">
      <h2
        className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
        style={{ color: 'var(--text-muted)' }}
      >
        Match Telemetry
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Card 1: Key Performers */}
        <button
          type="button"
          onClick={onJumpToScorecard}
          className="card px-3.5 py-2.5 text-left min-h-[76px] flex flex-col justify-between gap-1.5 cursor-pointer min-w-0 hover:border-[var(--border-strong)] transition-colors duration-150"
        >
          <div
            className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" style={{ color: '#eab308' }} aria-hidden="true" />
              Key Performers
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-55" aria-hidden="true" />
          </div>

          <div className="space-y-0.5 text-[12.5px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                {topBatter ? topBatter.name : '—'}
              </span>
              <span className="tnum shrink-0 font-bold" style={{ color: 'var(--text-primary)' }}>
                {topBatter ? `${topBatter.runs}(${topBatter.balls})` : '0(0)'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">{topBowler ? topBowler.name : '—'}</span>
              <span className="tnum shrink-0 font-medium">
                {topBowler ? `${topBowler.wickets}/${topBowler.runsConceded} (${topBowler.overs})` : '0/0 (0.0)'}
              </span>
            </div>
          </div>
        </button>

        {/* Card 2: Last 12 Balls (real match data replacing unbacked AI Win Engine) */}
        <div className="card px-3.5 py-2.5 min-h-[76px] flex flex-col justify-between gap-1 min-w-0">
          <div
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Flame className="w-3.5 h-3.5" style={{ color: 'var(--ball-six-bg)' }} aria-hidden="true" />
            Last {recent12.length} {recent12.length === 1 ? 'Ball' : 'Balls'}
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-bold leading-none tnum" style={{ color: 'var(--text-primary)' }}>
              {last12Runs}{' '}
              <span className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                {last12Runs === 1 ? 'run' : 'runs'}
              </span>
            </span>
            <span className="tnum text-[12px] font-semibold" style={{ color: last12Wkts > 0 ? 'var(--live-red)' : 'var(--text-secondary)' }}>
              {last12Wkts} wkt
            </span>
          </div>

          <div className="text-[11px] tnum" style={{ color: 'var(--text-muted)' }}>
            {last12Fours} four{last12Fours === 1 ? '' : 's'} · {last12Sixes} six{last12Sixes === 1 ? '' : 'es'}
          </div>
        </div>

        {/* Card 3 Desktop (lg+): Run Rate Pulse with real per-over sparkline */}
        <div className="hidden lg:flex card px-3.5 py-2.5 min-h-[76px] flex-col justify-between gap-1 min-w-0">
          <div
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {needed !== null ? 'Chase Pulse' : 'Run Rate Pulse'}
          </div>

          <div className="flex items-end justify-between gap-2">
            <div>
              {needed !== null ? (
                <>
                  <div className="text-[22px] font-bold leading-none tnum" style={{ color: 'var(--text-primary)' }}>
                    {needed}{' '}
                    <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      off {ballsLeft}b
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold tnum mt-1" style={{ color: 'var(--live-green-text)' }}>
                    RRR {activeInn.requiredRunRate !== null ? activeInn.requiredRunRate.toFixed(2) : '—'}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[22px] font-bold leading-none tnum" style={{ color: 'var(--text-primary)' }}>
                    {projectedCrr}{' '}
                    <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      proj
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold tnum mt-1" style={{ color: 'var(--live-green-text)' }}>
                    +2 RPO: {projectedPlus2}
                  </div>
                </>
              )}
            </div>
            <MiniSparkline values={rrSeries} />
          </div>
        </div>

        {/* Card 3 Mobile (< lg): Quick-jump Prediction card */}
        <button
          type="button"
          onClick={onJumpToPredict}
          className="lg:hidden card px-3.5 py-2.5 text-left min-h-[76px] flex flex-col justify-between gap-1 cursor-pointer min-w-0"
          style={
            predTarget
              ? { backgroundColor: 'var(--info-bg)', borderColor: 'var(--info-border)' }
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
              <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
                Over {predTarget.over} Open (Inn {predTarget.innings})
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Pick 0–5, 6–10, or 11+ runs
              </div>
            </>
          ) : (
            <>
              <div className="text-[13px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Waiting for next innings
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                View predictions &amp; history
              </div>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
