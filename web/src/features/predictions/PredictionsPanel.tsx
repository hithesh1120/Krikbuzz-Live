import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Target } from 'lucide-react';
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
      setFeedback({ kind: 'ok', text: `Saved prediction: ${bucket} runs.` });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
    onError: (err) => {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Could not save prediction.',
      });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
  });

  const target = data?.target ?? null;
  const alreadyPredicted = target
    ? data?.myPredictions.find(
        (p) =>
          p.cycleNumber === target.cycleNumber &&
          p.innings === target.innings &&
          p.overNumber === target.over,
      )
    : undefined;

  return (
    <div className="space-y-3">
      <section className="surface-card rounded-xl p-4" aria-label="Over predictions">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide flex items-center gap-1.5">
            <Target className="w-4 h-4" style={{ color: 'var(--accent-turf)' }} aria-hidden="true" />
            Next Over Runs
          </h2>
          <span className="text-[10px] font-mono-num uppercase px-2 py-0.5 rounded border" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            10 Exact · 3 Close
          </span>
        </div>

        {isLoading ? (
          <p className="text-xs py-4" style={{ color: 'var(--text-muted)' }}>Loading prediction window…</p>
        ) : isError ? (
          <p className="text-xs py-4" style={{ color: 'var(--accent-crimson)' }}>Unable to load predictions right now.</p>
        ) : !target ? (
          <div className="rounded-lg border p-3 text-xs flex items-center gap-2" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>No upcoming over is open right now. Waiting for the next innings or cycle.</span>
          </div>
        ) : (
          <>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
              Target: <strong style={{ color: 'var(--text-primary)' }}>Innings {target.innings}, Over {target.over}</strong>
              {' '}— {target.reason}
            </p>

            {alreadyPredicted ? (
              <div
                className="rounded-lg border p-3 text-xs"
                style={{
                  borderColor: 'var(--accent-turf)',
                  backgroundColor: 'var(--accent-turf-soft)',
                }}
              >
                Locked in your pick: <strong className="font-mono-num">{alreadyPredicted.bucket}</strong> runs for
                Innings {alreadyPredicted.innings}, Over {alreadyPredicted.overNumber}.
              </div>
            ) : !user ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full min-h-[44px] rounded-lg text-xs font-bold uppercase tracking-wider"
                style={{ backgroundColor: 'var(--accent-turf)', color: 'var(--text-on-accent)' }}
              >
                Sign in to predict runs
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {PREDICTION_BUCKETS.map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    disabled={submitMutation.isPending}
                    onClick={() => {
                      setFeedback(null);
                      submitMutation.mutate(bucket);
                    }}
                    className="min-h-[48px] rounded-lg border font-mono-num text-sm font-bold transition-colors disabled:opacity-60"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {bucket}
                  </button>
                ))}
              </div>
            )}

            {feedback && (
              <p
                role="status"
                className="mt-2.5 text-xs rounded-lg border px-3 py-2"
                style={{
                  borderColor: feedback.kind === 'ok' ? 'var(--accent-turf)' : 'var(--accent-crimson)',
                  backgroundColor: feedback.kind === 'ok' ? 'var(--accent-turf-soft)' : 'var(--accent-crimson-soft)',
                  color: feedback.kind === 'ok' ? 'var(--accent-turf)' : 'var(--accent-crimson)',
                }}
              >
                {feedback.text}
              </p>
            )}

            {/* Real crowd distribution calculated strictly from saved predictions */}
            {data?.crowd && data.crowd.total > 0 && (
              <div className="mt-4 pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="uppercase tracking-wider font-semibold">Crowd Picks</span>
                  <span className="font-mono-num">{data.crowd.total} saved</span>
                </div>
                {PREDICTION_BUCKETS.map((bucket) => {
                  const count = data.crowd!.counts[bucket] ?? 0;
                  const pct = Math.round((count / data.crowd!.total) * 100);
                  return (
                    <div key={bucket} className="space-y-1">
                      <div className="flex justify-between text-[11px] font-mono-num">
                        <span>{bucket}</span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {pct}% ({count})
                        </span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--accent-turf)' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {user && data && data.myPredictions.length > 0 && (
        <section className="surface-card rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b text-xs font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
            Your Recent Picks
          </div>
          <ul className="divide-y text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
            {data.myPredictions.slice(0, 8).map((p) => (
              <li key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <span className="font-semibold">
                    Inn {p.innings} · Ov {p.overNumber}
                  </span>
                  <span className="ml-2 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    Pick {p.bucket}
                  </span>
                  {p.actualRuns !== null && (
                    <span className="ml-2 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      → {p.actualRuns} runs
                    </span>
                  )}
                </div>
                <span
                  className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded border uppercase"
                  style={{
                    borderColor:
                      p.status === 'pending'
                        ? 'var(--border-hairline)'
                        : p.pointsAwarded === 10
                          ? 'var(--accent-turf)'
                          : p.pointsAwarded === 3
                            ? 'var(--accent-amber)'
                            : 'var(--border-hairline)',
                    color:
                      p.status === 'pending'
                        ? 'var(--text-muted)'
                        : p.pointsAwarded === 10
                          ? 'var(--accent-turf)'
                          : p.pointsAwarded === 3
                            ? 'var(--accent-amber)'
                            : 'var(--text-muted)',
                  }}
                >
                  {p.status === 'pending' ? 'OPEN' : p.status === 'void' ? 'VOID' : `+${p.pointsAwarded}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
