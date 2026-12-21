import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PREDICTION_BUCKETS, type PredictionBucket } from '@krikbuzz/shared';
import { useAuth } from '../../app/AuthContext';
import { api, ApiError } from '../../lib/api';

interface PredictionsPanelProps {
  matchId: string;
  onRequireAuth: () => void;
  onOpenProfile?: () => void;
}

export function PredictionsPanel({ matchId, onRequireAuth, onOpenProfile }: PredictionsPanelProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<PredictionBucket | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['predictions', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getPredictionState(matchId),
    refetchInterval: 4000,
  });

  const submit = useMutation({
    mutationFn: (bucket: PredictionBucket) => {
      if (!data?.target) throw new Error('No open over');
      return api.submitPrediction(matchId, {
        innings: data.target.innings,
        over: data.target.over,
        bucket,
      });
    },
    onSuccess: (_res, bucket) => {
      setSelected(null);
      setMsg({ kind: 'ok', text: `Prediction saved: ${bucket} runs.` });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
    onError: (err) => {
      setMsg({ kind: 'err', text: err instanceof ApiError ? err.message : 'Unable to save prediction.' });
      void qc.invalidateQueries({ queryKey: ['predictions', matchId] });
    },
  });

  const target = data?.target ?? null;
  const existing = target
    ? data?.myPredictions.find(
        (p) => p.cycleNumber === target.cycleNumber && p.innings === target.innings && p.overNumber === target.over,
      )
    : undefined;

  return (
    <div className="space-y-4">
      {user && onOpenProfile && (
        <div
          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs"
          style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}
        >
          <span>Signed in as <strong>{user.name}</strong></span>
          <button
            type="button"
            onClick={onOpenProfile}
            className="font-semibold underline underline-offset-2 cursor-pointer"
            style={{ color: 'var(--brand)' }}
          >
            History
          </button>
        </div>
      )}

      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <h3 className="text-sm font-bold">Predict next over</h3>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>10 exact · 3 close</span>
        </div>

        {isLoading ? (
          <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>Checking open over…</p>
        ) : isError ? (
          <p className="py-4 text-xs" style={{ color: 'var(--danger)' }}>Unable to load predictions.</p>
        ) : !target ? (
          <p className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
            No upcoming over open right now. Next window opens at the start of the next innings.
          </p>
        ) : (
          <div className="space-y-3 mt-2">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Open: <strong>Innings {target.innings}, Over {target.over}</strong>. Locks automatically when its first ball is bowled.
            </p>

            {existing ? (
              <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--text-primary)' }}>
                Picked <strong className="tnum">{existing.bucket} runs</strong> for Innings {existing.innings}, Over {existing.overNumber}. Results post once the over ends.
              </div>
            ) : !user ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full min-h-[42px] rounded-lg text-sm font-semibold"
                style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
              >
                Sign in to predict
              </button>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Predicted runs">
                  {PREDICTION_BUCKETS.map((bucket) => {
                    const active = selected === bucket;
                    return (
                      <button
                        key={bucket}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setSelected(bucket);
                          setMsg(null);
                        }}
                        className="min-h-[44px] rounded-lg border text-sm font-bold tnum transition-colors"
                        style={
                          active
                            ? { backgroundColor: 'var(--brand)', borderColor: 'var(--brand)', color: 'var(--brand-text)' }
                            : { backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                        }
                      >
                        {bucket}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={!selected || submit.isPending}
                  onClick={() => selected && submit.mutate(selected)}
                  className="w-full min-h-[42px] rounded-lg text-sm font-semibold disabled:opacity-45"
                  style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-text)' }}
                >
                  {submit.isPending ? 'Saving…' : selected ? `Lock in ${selected} runs` : 'Choose a range'}
                </button>
              </div>
            )}

            {msg && (
              <p
                role="status"
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: msg.kind === 'ok' ? 'var(--brand-soft)' : 'var(--danger-soft)',
                  color: msg.kind === 'ok' ? 'var(--brand)' : 'var(--danger)',
                }}
              >
                {msg.text}
              </p>
            )}

            {data?.crowd && data.crowd.total > 0 ? (
              <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--border)' }}>
                <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>Community picks · Over {data.crowd.over}</span>
                  <span className="tnum">{data.crowd.total} total</span>
                </div>
                {PREDICTION_BUCKETS.map((bucket) => {
                  const cnt = data.crowd!.counts[bucket] ?? 0;
                  const pct = Math.round((cnt / data.crowd!.total) * 100);
                  return (
                    <div key={bucket} className="grid grid-cols-[38px_1fr_36px] items-center gap-2 text-[11px] tnum">
                      <span className="font-medium">{bucket}</span>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-muted)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--brand)' }} />
                      </div>
                      <span className="text-right" style={{ color: 'var(--text-muted)' }}>{pct}%</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] pt-2 border-t" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                No picks submitted for Over {target.over} yet.
              </p>
            )}
          </div>
        )}
      </div>

      {user && data && data.myPredictions.length > 0 && (
        <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <h4 className="text-xs font-bold mb-2" style={{ color: 'var(--text-secondary)' }}>Your recent picks</h4>
          <table className="w-full text-xs">
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {data.myPredictions.slice(0, 6).map((p) => (
                <tr key={p.id} style={{ borderColor: 'var(--border)' }}>
                  <td className="py-1.5 tnum font-medium">I{p.innings}.{p.overNumber}</td>
                  <td className="py-1.5 tnum" style={{ color: 'var(--text-muted)' }}>{p.bucket}</td>
                  <td className="py-1.5 text-right tnum" style={{ color: 'var(--text-muted)' }}>
                    {p.status === 'pending' ? 'Open' : p.status === 'void' ? 'Void' : `${p.actualRuns}r`}
                  </td>
                  <td className="py-1.5 text-right tnum font-bold" style={{ color: p.pointsAwarded === 10 ? 'var(--brand)' : 'var(--text-secondary)' }}>
                    {p.status === 'pending' ? '—' : `+${p.pointsAwarded}`}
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
