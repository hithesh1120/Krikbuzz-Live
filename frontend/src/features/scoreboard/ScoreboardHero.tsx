import type { BallRecord, InningsState, MatchSnapshot } from '@krikbuzz/shared';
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

  const totalBalls = Math.max(1, match.maxOvers * 6);
  const progressPct = Math.min(100, Math.max(0, (activeInn.legalBalls / totalBalls) * 100));

  const needed =
    activeInn.target !== null ? Math.max(0, activeInn.target - activeInn.runs) : null;
  const ballsLeft = Math.max(0, totalBalls - activeInn.legalBalls);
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

  const isLive = match.status === 'live';
  const lastBallColors = lastBall ? ballBadgeColors(lastBall) : null;
  const lastBallText = lastBall ? ballBadgeLabel(lastBall) : '—';

  return (
    <section aria-label="Match scoreboard" className="page-shell px-3 sm:px-4 pt-3.5 sm:pt-4">
      <div className="hero-panel relative overflow-hidden px-3.5 sm:px-6 py-3 sm:py-5 md:min-h-[192px] flex flex-col justify-between gap-3 sm:gap-4">
        {/* Full-width stadium & glowing perspective pitch banner blended continuously across hero */}
        <img
          src="/hero-stadium.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none hidden md:block absolute inset-0 w-full h-full object-cover"
          style={{
            objectPosition: '58% 52%',
            opacity: 'var(--hero-img-opacity)',
            filter: 'var(--hero-img-filter)',
          }}
        />

        {/* Theme-aware atmospheric gradient overlay (adds soft blue/green glow behind left team & score) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'var(--hero-overlay)' }}
        />

        {/* Top micro-strip */}
        <div
          className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider"
          style={{ color: 'var(--hero-text-muted)' }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {isLive && (
              <span
                className="inline-flex sm:hidden items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
                style={{
                  backgroundColor:
                    connectionState === 'LIVE' ? '#dc2626' : connectionState === 'OFFLINE' ? '#475569' : '#d97706',
                }}
                title={`WebSocket: ${connectionState} · #${lastSeq}${latencyMs ? ` · ${latencyMs}ms` : ''}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white live-dot" aria-hidden="true" />
                {connectionState === 'LIVE' ? 'LIVE' : connectionState === 'OFFLINE' ? 'OFFLINE' : 'SYNCING'}
              </span>
            )}
            {isLive && (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white glow-live-red"
                style={{
                  backgroundColor:
                    connectionState === 'LIVE' ? '#dc2626' : connectionState === 'OFFLINE' ? '#475569' : '#d97706',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white live-dot" aria-hidden="true" />
                LIVE
              </span>
            )}
            <span style={{ color: 'var(--hero-text-secondary)' }}>
              T{match.maxOvers} Match · Innings {match.currentInnings} · Match #{match.currentCycle}
            </span>
          </div>

          {activeInn.isFreeHit && (
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--hero-freehit-bg)',
                color: 'var(--hero-freehit-fg)',
                border: '1px solid var(--hero-freehit-border)',
              }}
            >
              Free Hit
            </span>
          )}
        </div>

        {/* Main Hero Row */}
        <div
          className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-5"
          aria-live="polite"
          aria-atomic="true"
        >
          {/* Left: Stacked teams with 44px round crests + VS */}
          <div className="flex items-center gap-5 sm:gap-7 min-w-0">
            <div className="space-y-2.5 min-w-0">
              {/* Batting team */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge teamId={activeInn.battingTeamId} size={44} ringClass="glow-batting-crest" />
                <div className="min-w-0">
                  <div
                    className="text-[20px] font-bold leading-tight tracking-tight"
                    style={{ color: 'var(--hero-text)' }}
                  >
                    {activeInn.battingTeamId}
                  </div>
                  <div
                    className="text-[12px] truncate max-w-[165px]"
                    style={{ color: 'var(--hero-text-secondary)' }}
                  >
                    {activeInn.battingTeamName}
                  </div>
                </div>
              </div>

              {/* Bowling / second team */}
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge
                  teamId={otherTeamId}
                  size={44}
                  ringClass="ring-1 ring-slate-400/40"
                />
                <div className="min-w-0">
                  <div
                    className="text-[20px] font-bold leading-tight tracking-tight opacity-90"
                    style={{ color: 'var(--hero-text)' }}
                  >
                    {otherTeamId}
                  </div>
                  <div
                    className="text-[12px] truncate max-w-[180px]"
                    style={{ color: 'var(--hero-text-muted)' }}
                  >
                    {activeInn.innings === 2
                      ? `${otherTeamName} · ${inn1.runs}/${inn1.wickets} (${inn1.overs})`
                      : otherTeamName}
                  </div>
                </div>
              </div>
            </div>

            <span
              className="hidden sm:inline-block text-[11px] font-semibold tracking-widest select-none opacity-80"
              style={{ color: 'var(--hero-text-muted)' }}
            >
              VS
            </span>
          </div>

          {/* Center: Main score, overs, status line & innings progress bar */}
          <div className="flex-1 min-w-0 md:max-w-[330px] space-y-2">
            <div className="flex items-baseline gap-2.5">
              <span
                className="text-[36px] sm:text-[40px] font-bold leading-none tracking-tight tnum"
                style={{ color: 'var(--hero-text)' }}
              >
                {activeInn.runs}/{activeInn.wickets}
              </span>
              <span
                className="text-[14px] font-medium tnum"
                style={{ color: 'var(--hero-text-secondary)' }}
              >
                ({activeInn.overs} ov)
              </span>
            </div>

            <p
              className="text-[12.5px] font-medium leading-snug"
              style={{ color: 'var(--hero-text-secondary)' }}
            >
              {situationText}
            </p>

            {/* Thin green innings progress bar with glowing knob */}
            <div
              className="relative h-1.5 w-full max-w-[260px] rounded-full mt-1"
              style={{ backgroundColor: 'var(--hero-track-bg)' }}
              role="progressbar"
              aria-label="Innings progress"
              aria-valuenow={Math.round(progressPct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%`, backgroundColor: 'var(--hero-progress-fill)' }}
              />
              <span
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full glow-progress-knob"
                style={{ left: `${progressPct}%`, backgroundColor: 'var(--hero-progress-fill)' }}
              />
            </div>
          </div>

          {/* Far Right: 3 equal translucent stat boxes */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 w-full md:w-auto md:shrink-0">
            <div
              className="rounded-lg px-2.5 sm:px-3.5 py-2.5 text-center md:min-w-[88px] flex flex-col justify-center"
              style={{
                backgroundColor: 'var(--hero-stat-bg)',
                border: '1px solid var(--hero-stat-border)',
              }}
            >
              <div
                className="text-[10px] font-medium uppercase tracking-wider whitespace-nowrap"
                style={{ color: 'var(--hero-text-muted)' }}
              >
                CRR
              </div>
              <div
                className="text-[20px] sm:text-[22px] font-bold leading-tight mt-0.5 tnum"
                style={{ color: 'var(--hero-text)' }}
              >
                {activeInn.runRate.toFixed(2)}
              </div>
            </div>

            <div
              className="rounded-lg px-2.5 sm:px-3.5 py-2.5 text-center md:min-w-[94px] flex flex-col justify-center"
              style={{
                backgroundColor: 'var(--hero-stat-bg)',
                border: '1px solid var(--hero-stat-border)',
              }}
            >
              <div
                className="text-[10px] font-medium uppercase tracking-wider whitespace-nowrap"
                style={{ color: 'var(--hero-text-muted)' }}
              >
                {activeInn.target !== null ? 'TARGET' : 'PROJ SCORE'}
              </div>
              <div
                className="text-[20px] sm:text-[22px] font-bold leading-tight mt-0.5 tnum"
                style={{ color: 'var(--hero-text)' }}
              >
                {activeInn.target !== null ? activeInn.target : projectedScore}
              </div>
            </div>

            <div
              className="rounded-lg px-2.5 sm:px-3.5 py-2.5 text-center md:min-w-[88px] flex flex-col items-center justify-center"
              style={{
                backgroundColor: 'var(--hero-stat-bg)',
                border: '1px solid var(--hero-stat-border)',
              }}
            >
              <div
                className="text-[10px] font-medium uppercase tracking-wider whitespace-nowrap mb-1"
                style={{ color: 'var(--hero-text-muted)' }}
              >
                Last Ball
              </div>
              <span
                className={`${lastBallText.length >= 2 ? 'px-2 min-w-[30px]' : 'w-8'} h-8 rounded-full inline-flex items-center justify-center text-[13px] font-bold leading-none tnum`}
                style={
                  lastBallColors && (lastBall?.runsOffBat === 4 || lastBall?.runsOffBat === 6 || lastBall?.isWicket)
                    ? { backgroundColor: lastBallColors.bg, color: lastBallColors.fg }
                    : { backgroundColor: '#2862e8', color: '#ffffff' }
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
