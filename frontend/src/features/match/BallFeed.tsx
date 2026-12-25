import { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import type { BallRecord, InningsSummaryRecord } from '@krikbuzz/shared';
import { ballBadgeColors, ballBadgeLabel } from '../scoreboard/OverStrip';

interface BallFeedProps {
  balls: BallRecord[];
  summaries: InningsSummaryRecord[];
  cycleNumber: number;
}

type FeedFilter = 'all' | 'boundaries' | 'wickets' | 'extras';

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

function matchesFilter(ball: BallRecord, filter: FeedFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'boundaries') return ball.runsOffBat === 4 || ball.runsOffBat === 6;
  if (filter === 'wickets') return ball.isWicket;
  return ball.extraType !== null;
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

const FILTERS: Array<{ id: FeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'boundaries', label: '4s & 6s' },
  { id: 'wickets', label: 'Wickets' },
  { id: 'extras', label: 'Extras' },
];

export function InningsSummaryBanner({ summary }: { summary: InningsSummaryRecord }) {
  const [open, setOpen] = useState(true);
  return (
    <aside
      className="card overflow-hidden"
      style={{ borderLeft: '3px solid var(--brand)' }}
      aria-label={`Innings ${summary.innings} summary`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider truncate" style={{ color: 'var(--text-primary)' }}>
            Innings {summary.innings} Summary
          </h3>
          <span
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
          >
            {summary.source === 'ai' ? 'AI Recap' : 'Match Recap'}
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 shrink-0 opacity-60" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0 opacity-60" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-3 sm:px-4 pb-3 pt-1 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[13px] font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>
            {summary.summaryText}
          </p>
          <ol className="space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {summary.highlights.slice(0, 3).map((h, i) => (
              <li key={i} className="flex items-baseline gap-2">
                <span className="font-mono font-bold text-[11px] shrink-0" style={{ color: 'var(--brand)' }}>
                  0{i + 1}
                </span>
                <span>{h}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </aside>
  );
}

export function BallFeed({ balls, summaries, cycleNumber }: BallFeedProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [toggledOvers, setToggledOvers] = useState<Record<string, boolean>>({});

  const cycleSummaries = summaries.filter((s) => s.cycleNumber === cycleNumber);
  const allGroups = groupByOver(balls, cycleNumber);
  const filteredGroups =
    filter === 'all'
      ? allGroups
      : allGroups
          .map((g) => ({ ...g, balls: g.balls.filter((b) => matchesFilter(b, filter)) }))
          .filter((g) => g.balls.length > 0);

  const cycleBalls = balls.filter((b) => b.cycleNumber === cycleNumber);
  const anyAi = cycleBalls.some((b) => b.commentarySource === 'ai');
  const latestSeq = cycleBalls.length > 0 ? cycleBalls[cycleBalls.length - 1]!.seq : null;

  const toggleOver = (key: string, defaultExpanded: boolean) => {
    setToggledOvers((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

  return (
    <div className="space-y-3">
      {cycleSummaries.map((sum) => (
        <InningsSummaryBanner key={`${sum.cycleNumber}-${sum.innings}`} summary={sum} />
      ))}

      <div className="card overflow-hidden">
        {/* Header + Quick filters + Honest Commentary Source Badge */}
        <div
          className="px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h2 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Commentary
            </h2>
            <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label="Filter commentary">
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.id)}
                    className="min-h-[30px] sm:min-h-0 px-2.5 py-1 sm:py-0.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: 'var(--brand-btn-bg, var(--brand))', color: 'var(--brand-text)' }
                        : {
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--border)',
                          }
                    }
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: anyAi ? 'var(--brand-soft)' : 'var(--bg-card)',
              border: `1px solid ${anyAi ? 'rgba(16, 185, 129, 0.35)' : 'var(--border)'}`,
              color: anyAi ? 'var(--brand)' : 'var(--text-muted)',
            }}
          >
            {anyAi && (
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--brand)' }} aria-hidden="true" />
            )}
            <span>{anyAi ? 'AI Commentary' : 'Live Feed'}</span>
          </span>
        </div>

        {filteredGroups.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {filter === 'all'
                ? `Waiting for the first delivery of Match #${cycleNumber}…`
                : `No ${filter === 'boundaries' ? 'fours or sixes' : filter} recorded in this match yet.`}
            </p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
                style={{ color: 'var(--brand)' }}
              >
                Show all deliveries
              </button>
            )}
          </div>
        ) : (
          <div>
            {filteredGroups.map((group, idx) => {
              const defaultExpanded = filter !== 'all' || idx < 2;
              const isExpanded = toggledOvers[group.key] ?? defaultExpanded;

              return (
                <div key={group.key}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleOver(group.key, defaultExpanded)}
                    className="w-full px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b text-xs text-left cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-display font-extrabold text-sm tracking-wide uppercase" style={{ color: 'var(--text-primary)' }}>
                        {group.completed ? `END OF OVER ${group.overNumber}` : `OVER ${group.overNumber}`}
                      </span>
                      <span
                        className="font-mono px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          border: '1px solid var(--border)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {group.runs} run{group.runs === 1 ? '' : 's'}
                        {group.wickets > 0 ? `, ${group.wickets} wkt` : ''}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {group.bowlerName} · Inn {group.innings}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <span>
                        {group.teamId} {group.endScore}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 opacity-60" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 opacity-60" aria-hidden="true" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {[...group.balls].reverse().map((ball) => {
                        const colors = ballBadgeColors(ball);
                        const lbl = ballBadgeLabel(ball);
                        const isWideBadge = lbl.length >= 2;
                        const isLatest = ball.seq === latestSeq;
                        const accentStripe = colors.accent ?? 'transparent';
                        return (
                          <li
                            key={ball.seq}
                            className={`px-3 sm:px-4 py-2.5 flex items-start gap-2.5 sm:gap-3 transition-colors border-l-2 ${isLatest ? 'ball-slide-in' : ''}`}
                            style={{
                              borderBottomColor: 'var(--border)',
                              borderLeftColor: accentStripe,
                              backgroundColor: ball.isWicket ? 'var(--danger-soft)' : undefined,
                            }}
                          >
                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pt-0.5 min-w-[60px] sm:w-[72px]">
                              <span
                                className="font-mono text-[11px] sm:text-xs font-medium w-6 sm:w-7 text-right"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {ball.overNumber - 1}.{ball.ballInOver}
                              </span>
                              <span
                                className={`h-6 ${isWideBadge ? 'px-1.5 min-w-[26px] rounded-md' : 'w-6 rounded-full'} inline-flex items-center justify-center font-mono text-[11px] font-bold shrink-0 leading-none`}
                                style={{
                                  backgroundColor: colors.bg,
                                  color: colors.fg,
                                  border: `1px solid ${colors.border}`,
                                }}
                              >
                                {lbl}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 text-[13px] leading-snug">
                              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {ball.bowlerName} to {ball.strikerName},{' '}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {ball.commentaryText}
                              </span>
                              <div className="mt-0.5 text-[11px] font-mono flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                                <span>
                                  {ball.scoreSnapshot.battingTeamId} {ball.scoreSnapshot.runs}/{ball.scoreSnapshot.wickets}
                                </span>
                                {ball.commentarySource === 'ai' && (
                                  <span
                                    className="font-sans font-semibold px-1.5 rounded"
                                    style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                                  >
                                    AI
                                  </span>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
