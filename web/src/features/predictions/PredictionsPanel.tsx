import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PREDICTION_BUCKETS, type PredictionBucket } from '@krikbuzz/shared';
import { useAuth } from '../../app/AuthContext';
import { api, ApiError } from '../../lib/api';

interface PredictionsPanelProps {
  matchId: string;
  onRequireAuth: () => void;
}

export function PredictionsPanel({ matchId, onRequireAuth }: PredictionsPanelProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['predictions', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getPredictionState(matchId),
    refetchInterval: 4000,
  });

  const submitMutation = useMutation({
    mutationFn: (bucket: PredictionBucket) => {
      if (!data?.target) throw new Error('No open over');
      return api.submitPrediction(matchId, {
        innings: data.target.innings,
        over: data.target.over,
        bucket,
      });
    },
    onSuccess: (_res, bucket) => {
      setSelectedBucket(null);
      setFeedback({ kind: 'ok', text: `Prediction submitted: ${bucket} runs.` });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
    onError: (err) => {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to submit prediction.',
      });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
  });

  const target = data?.target ?? null;
  const savedPick = target
    ? data?.myPredictions.find(
        (p) =>
          p.cycleNumber === target.cycleNumber &&
          p.innings === target.innings &&
          p.overNumber === target.over,
      )
    : undefined;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="text-sm font-bold">Next-over prediction</h2>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            10 pts exact · 3 adjacent · 0 miss
          </span>
        </div>

        {isLoading ? (
          <p className="py-5 text-xs" style={{ color: 'var(--text-muted)' }}>Checking open over…</p>
        ) : isError ? (
          <p className="py-5 text-xs" style={{ color: 'var(--accent-crimson)' }}>
            Could not load prediction status.
          </p>
        ) : !target ? (
          <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            All overs for the current innings have started. The next window opens when the next innings begins.
          </p>
        ) : (
          <div className="pt-3 space-y-3">
            <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Open: <strong>Innings {target.innings}, Over {target.over}</strong>.
              <div style={{ color: 'var(--text-muted)' }}>
                Locks on the first delivery bowled in that over (including wides and no-balls).
              </div>
            </div>

            {savedPick ? (
              <div
                className="pl-3 py-2.5 border-l-2 text-xs"
                style={{ borderColor: 'var(--accent-forest)', backgroundColor: 'var(--bg-subtle)' }}
              >
                Your pick for Innings {savedPick.innings}, Over {savedPick.overNumber}:{' '}
                <strong className="font-mono-num">{savedPick.bucket} runs</strong>.
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Scored automatically once all 6 legal balls are bowled.
                </div>
              </div>
            ) : !user ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full min-h-[44px] rounded-sm text-sm font-semibold"
                style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
              >
                Sign in to predict runs
              </button>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Expected runs in over">
                  {PREDICTION_BUCKETS.map((bucket) => {
                    const active = selectedBucket === bucket;
                    return (
                      <button
                        key={bucket}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setSelectedBucket(bucket);
                          setFeedback(null);
                        }}
                        className="min-h-[48px] rounded-sm border font-mono-num text-sm font-semibold transition-colors"
                        style={
                          active
                            ? {
                                borderColor: 'var(--accent-forest)',
                                backgroundColor: 'var(--accent-forest)',
                                color: 'var(--text-on-accent)',
                              }
                            : {
                                borderColor: 'var(--border-strong)',
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        {bucket}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={!selectedBucket || submitMutation.isPending}
                  onClick={() => selectedBucket && submitMutation.mutate(selectedBucket)}
                  className="w-full min-h-[44px] rounded-sm text-sm font-semibold disabled:opacity-45"
                  style={{ backgroundColor: 'var(--accent-forest)', color: 'var(--text-on-accent)' }}
                >
                  {submitMutation.isPending
                    ? 'Submitting…'
                    : selectedBucket
                      ? `Submit ${selectedBucket} runs`
                      : 'Select a run range'}
                </button>
              </div>
            )}

            {feedback && (
              <p
                role="status"
                className="text-xs pl-3 py-2 border-l-2"
                style={{
                  borderColor: feedback.kind === 'ok' ? 'var(--accent-forest)' : 'var(--accent-crimson)',
                  color: feedback.kind === 'ok' ? 'var(--accent-forest)' : 'var(--accent-crimson)',
                  backgroundColor: feedback.kind === 'ok' ? 'var(--accent-forest-soft)' : 'var(--accent-crimson-soft)',
                }}
              >
                {feedback.text}
              </p>
            )}

            <div className="pt-2 border-t text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
              {data?.crowd && data.crowd.total > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
                    <span>Fan picks for Over {data.crowd.over}</span>
                    <span className="font-mono-num">{data.crowd.total} submitted</span>
                  </div>
                  {PREDICTION_BUCKETS.map((bucket) => {
                    const count = data.crowd!.counts[bucket] ?? 0;
                    const pct = Math.round((count / data.crowd!.total) * 100);
                    return (
                      <div key={bucket} className="grid grid-cols-[44px_1fr_52px] items-center gap-2 font-mono-num text-[11px]">
                        <span>{bucket}</span>
                        <div className="h-1.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent-forest)' }} />
                        </div>
                        <span className="text-right" style={{ color: 'var(--text-muted)' }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>
                  No other picks submitted for Over {target.over} yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {user && data && data.myPredictions.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider pb-2 border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            Your picks
          </h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th className="py-2 font-medium">Over</th>
                <th className="py-2 font-medium">Pick</th>
                <th className="py-2 font-medium text-right">Runs</th>
                <th className="py-2 font-medium text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {data.myPredictions.slice(0, 8).map((p) => (
                <tr key={p.id} style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="py-2 font-mono-num">I{p.innings}.{p.overNumber}</td>
                  <td className="py-2 font-mono-num">{p.bucket}</td>
                  <td className="py-2 font-mono-num text-right" style={{ color: 'var(--text-muted)' }}>
                    {p.status === 'pending' ? 'Open' : p.status === 'void' ? 'Void' : p.actualRuns}
                  </td>
                  <td
                    className="py-2 font-mono-num font-semibold text-right"
                    style={{
                      color:
                        p.pointsAwarded === 10
                          ? 'var(--accent-forest)'
                          : p.pointsAwarded === 3
                            ? 'var(--accent-ochre)'
                            : 'var(--text-muted)',
                    }}
                  >
                    {p.status === 'pending' ? '—' : p.pointsAwarded}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
