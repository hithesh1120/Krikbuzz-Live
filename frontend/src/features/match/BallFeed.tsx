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
      aria-label={`Innings ${summary.innings} summary`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-hover)] transition-colors duration-150"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="ai-pill inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold shrink-0">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            {summary.source === 'ai' ? 'AI Recap' : 'Recap'}
          </span>
          <h3 className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            Innings {summary.innings} Summary
          </h3>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-3 pt-2 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[13px] font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>
            {summary.summaryText}
          </p>
          <ol className="space-y-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            {summary.highlights.slice(0, 3).map((h, i) => (
              <li key={i} className="flex items-baseline gap-2">
                <span className="tnum font-semibold text-[11px] shrink-0" style={{ color: 'var(--brand)' }}>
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
  const [showRecap, setShowRecap] = useState(false);

  const cycleBalls = balls.filter((b) => b.cycleNumber === cycleNumber);
  const anyAi = cycleBalls.some((b) => b.commentarySource === 'ai');
  const cycleSummaries = summaries.filter((s) => s.cycleNumber === cycleNumber);
  const allGroups = groupByOver(balls, cycleNumber);
  const filteredGroups =
    filter === 'all'
      ? allGroups
      : allGroups
          .map((g) => ({ ...g, balls: g.balls.filter((b) => matchesFilter(b, filter)) }))
          .filter((g) => g.balls.length > 0);

  const toggleOver = (key: string, defaultExpanded: boolean) => {
    setToggledOvers((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

  return (
    <div className="space-y-3">
      {showRecap && cycleSummaries.map((sum) => (
        <InningsSummaryBanner key={`${sum.cycleNumber}-${sum.innings}`} summary={sum} />
      ))}

      <div className="card overflow-hidden">
        {/* Title left + filter pills right */}
        <div
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <h2
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-primary)' }}
            >
              Live Commentary
            </h2>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium"
              style={{
                backgroundColor: anyAi ? 'var(--live-green-soft)' : 'var(--bg-muted)',
                color: anyAi ? 'var(--live-green-text)' : 'var(--text-muted)',
                border: '1px solid var(--border)',
              }}
            >
              {anyAi && (
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--live-green)' }} aria-hidden="true" />
              )}
              {anyAi ? 'AI Commentary' : 'Live Feed'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter commentary">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className="min-h-[28px] px-3 rounded-full text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: 'var(--brand)', color: '#ffffff', border: '1px solid var(--brand)' }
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

            {cycleSummaries.length > 0 && (
              <button
                type="button"
                aria-pressed={showRecap}
                onClick={() => setShowRecap((v) => !v)}
                className="ai-pill min-h-[28px] px-3 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                AI Recap
              </button>
            )}
          </div>
        </div>

        {filteredGroups.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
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
          <div className="px-4 py-3 space-y-3">
            {filteredGroups.map((group, idx) => {
              const defaultExpanded = filter !== 'all' || idx < 2;
              const isExpanded = toggledOvers[group.key] ?? defaultExpanded;

              return (
                <div key={group.key} className="relative pl-4">
                  {/* Thin vertical timeline & dot */}
                  <span
                    aria-hidden="true"
                    className="absolute left-[4px] top-3 bottom-0 w-px"
                    style={{ backgroundColor: 'var(--border)' }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute left-[1px] top-[14px] w-[7px] h-[7px] rounded-full"
                    style={{ backgroundColor: idx === 0 ? 'var(--brand)' : 'var(--border-strong)' }}
                  />

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleOver(group.key, defaultExpanded)}
                    className="w-full px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[12px] text-left cursor-pointer hover:bg-[var(--bg-hover)] transition-colors duration-150"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                        {group.completed ? `End of Over ${group.overNumber}` : `Over ${group.overNumber}`}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span className="tnum font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {group.runs} run{group.runs === 1 ? '' : 's'}
                        {group.wickets > 0 ? `, ${group.wickets} wkt` : ''}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {group.bowlerName} · Inn {group.innings}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 tnum font-bold" style={{ color: 'var(--text-primary)' }}>
                      <span>
                        {group.teamId} {group.endScore}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <ul className="divide-y mt-1" style={{ borderColor: 'var(--border)' }}>
                      {[...group.balls].reverse().map((ball) => {
                        const colors = ballBadgeColors(ball);
                        const lbl = ballBadgeLabel(ball);
                        const isWideBadge = lbl.length >= 2;
                        return (
                          <li
                            key={ball.seq}
                            className="py-2.5 flex items-start gap-2.5 text-[13px]"
                            style={{
                              borderBottomColor: 'var(--border)',
                              backgroundColor: ball.isWicket ? 'var(--danger-soft)' : undefined,
                            }}
                          >
                            <span
                              className="tnum text-[11px] font-medium w-7 text-right pt-0.5 shrink-0"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {ball.overNumber - 1}.{ball.ballInOver}
                            </span>

                            <span
                              className={`h-5 ${isWideBadge ? 'px-1.5 min-w-[22px]' : 'w-5'} rounded-[5px] inline-flex items-center justify-center tnum text-[10.5px] font-bold shrink-0 mt-0.5 leading-none`}
                              style={{
                                backgroundColor: colors.bg,
                                color: colors.fg,
                                border: `1px solid ${colors.border}`,
                              }}
                            >
                              {lbl}
                            </span>

                            <div className="min-w-0 flex-1 leading-snug">
                              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {ball.bowlerName} to {ball.strikerName},{' '}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {ball.commentaryText}
                              </span>
                              {ball.commentarySource === 'ai' && (
                                <span
                                  className="ml-1.5 inline-block text-[9.5px] font-semibold px-1.5 rounded align-middle"
                                  style={{ backgroundColor: 'var(--live-green-soft)', color: 'var(--live-green-text)' }}
                                >
                                  AI
                                </span>
                              )}
                            </div>

                            <span
                              className="tnum text-[12px] font-bold shrink-0 pt-0.5"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {ball.scoreSnapshot.battingTeamId} {ball.scoreSnapshot.runs}/{ball.scoreSnapshot.wickets}
                            </span>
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
