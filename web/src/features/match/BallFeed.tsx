import { Sparkles } from 'lucide-react';
import type { BallRecord, InningsSummaryRecord } from '@krikbuzz/shared';

interface BallFeedProps {
  balls: BallRecord[];
  summaries: InningsSummaryRecord[];
}

function outcomeBadge(ball: BallRecord): { text: string; color: string; bg: string } {
  if (ball.isWicket) {
    return { text: 'W', color: 'var(--accent-crimson)', bg: 'var(--accent-crimson-soft)' };
  }
  if (ball.extraType === 'WD') {
    return { text: 'WD', color: 'var(--text-primary)', bg: 'var(--bg-elevated)' };
  }
  if (ball.extraType === 'NB') {
    return { text: 'NB', color: 'var(--text-primary)', bg: 'var(--bg-elevated)' };
  }
  if (ball.runsOffBat === 6 || ball.runsOffBat === 4) {
    return { text: String(ball.runsOffBat), color: 'var(--accent-amber)', bg: 'var(--accent-amber-soft)' };
  }
  return {
    text: ball.extraType ? `${ball.runsExtras}${ball.extraType}` : String(ball.totalRuns),
    color: 'var(--text-muted)',
    bg: 'var(--bg-subtle)',
  };
}

export function BallFeed({ balls, summaries }: BallFeedProps) {
  const ordered = [...balls].reverse();

  return (
    <div className="space-y-3">
      {summaries.length > 0 && (
        <div className="surface-card rounded-xl p-4 space-y-2" aria-label="Innings summaries">
          {summaries.map((sum) => (
            <div key={`${sum.cycleNumber}-${sum.innings}`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="font-display text-lg font-bold uppercase tracking-wide">
                  Innings {sum.innings} Summary
                </h3>
                <span
                  className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded border"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  {sum.source === 'ai' ? 'AI' : 'TEMPLATE'}
                </span>
              </div>
              <p className="text-xs mb-2" style={{ color: 'var(--text-primary)' }}>
                {sum.summaryText}
              </p>
              <ul className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono-num" style={{ color: 'var(--accent-turf)' }}>
                      {i + 1}.
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="surface-card rounded-xl overflow-hidden">
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Ball-by-Ball Commentary
          </h2>
          <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
            {ordered.length} balls
          </span>
        </div>

        {ordered.length === 0 ? (
          <p className="p-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Waiting for the next simulated delivery…
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {ordered.slice(0, 40).map((ball) => {
              const badge = outcomeBadge(ball);
              return (
                <li
                  key={ball.seq}
                  className="px-4 py-3 flex items-start gap-3 animate-ball-pop"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex flex-col items-center shrink-0 w-10">
                    <span
                      className="w-8 h-8 rounded-md flex items-center justify-center font-mono-num text-xs font-bold border"
                      style={{ color: badge.color, backgroundColor: badge.bg, borderColor: badge.color }}
                    >
                      {badge.text}
                    </span>
                    <span className="mt-1 font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {ball.overNumber - 1}.{ball.ballInOver}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs mb-0.5">
                      <span className="font-semibold truncate">
                        {ball.bowlerName} to {ball.strikerName}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[9px] font-mono-num uppercase px-1.5 py-0.5 rounded border shrink-0"
                        style={{
                          borderColor: ball.commentarySource === 'ai' ? 'var(--accent-turf)' : 'var(--border-hairline)',
                          color: ball.commentarySource === 'ai' ? 'var(--accent-turf)' : 'var(--text-muted)',
                        }}
                      >
                        {ball.commentarySource === 'ai' && <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />}
                        {ball.commentarySource === 'ai' ? 'AI' : 'TEMPLATE'} · #{ball.seq}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {ball.commentaryText}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
