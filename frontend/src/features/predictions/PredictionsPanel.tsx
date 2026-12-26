import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { PREDICTION_BUCKETS, type PredictionBucket } from '@krikbuzz/shared';
import { useAuth } from '../../app/AuthContext';
import { api, ApiError } from '../../lib/api';

interface PredictionsPanelProps {
  matchId: string;
  onRequireAuth: (message?: string) => void;
  onOpenProfile?: () => void;
  onJumpToRanks?: () => void;
}

const BUCKET_META: Record<PredictionBucket, { title: string; sub: string }> = {
  '0-5': { title: '0–5 Runs', sub: 'Tight' },
  '6-10': { title: '6–10 Runs', sub: 'Steady' },
  '11+': { title: '11+ Runs', sub: 'Explosive' },
};

export function PredictionsPanel({
  matchId,
  onRequireAuth,
  onOpenProfile,
  onJumpToRanks,
}: PredictionsPanelProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<PredictionBucket | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['predictions', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getPredictionState(matchId),
    refetchInterval: 4000,
  });

  const lbQuery = useQuery({
    queryKey: ['leaderboard', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getLeaderboard(matchId),
    refetchInterval: 8000,
  });

  const target = data?.target ?? null;
  const targetKey = target ? `${target.cycleNumber}-${target.innings}-${target.over}` : 'none';
  const userIdKey = user?.id ?? 'anon';

  useEffect(() => {
    setMsg(null);
    setSelected(null);
  }, [userIdKey, targetKey]);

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

  const existing =
    user && target
      ? data?.myPredictions.find(
          (p) =>
            p.cycleNumber === target.cycleNumber &&
            p.innings === target.innings &&
            p.overNumber === target.over,
        )
      : undefined;

  const crowdTotal = data?.crowd && target && data.crowd.over === target.over ? data.crowd.total : 0;

  const safeMsg =
    !msg
      ? null
      : msg.kind === 'ok' && (!user || (crowdTotal === 0 && !existing))
        ? null
        : msg;

  const handleBucketClick = (bucket: PredictionBucket) => {
    if (!target) return;
    if (!user) {
      onRequireAuth(`Sign in to lock your pick for Over ${target.over}`);
      return;
    }
    if (existing || submit.isPending) return;
    setSelected(bucket);
    setMsg(null);
  };

  const top3 = lbQuery.data?.entries.slice(0, 3) ?? [];

  return (
    <div className="flex flex-col gap-3.5 h-full">
      {/* Section Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
          <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Predict next over
          </h3>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-full tnum"
            style={{ backgroundColor: 'var(--live-green-soft)', color: 'var(--live-green-text)' }}
          >
            +10 exact · +3 close
          </span>
        </div>

        {isLoading ? (
          <p className="py-4 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Checking open over…
          </p>
        ) : isError ? (
          <p className="py-4 text-[12px]" style={{ color: 'var(--danger)' }}>
            Unable to load predictions.
          </p>
        ) : !target ? (
          <div
            className="rounded-lg border p-3 mt-2 text-[12px] leading-relaxed"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            All overs for this innings are open or underway. Next window opens with the next innings or match.
          </div>
        ) : (
          <div className="space-y-2.5 mt-1.5">
            <div className="flex items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              <span>
                Open: <strong style={{ color: 'var(--text-primary)' }}>Inn {target.innings}, Over {target.over}</strong>
              </span>
              <span className="tnum">
                {crowdTotal} {crowdTotal === 1 ? 'pick' : 'picks'}
              </span>
            </div>

            {!user && (
              <button
                type="button"
                onClick={() => onRequireAuth(`Sign in to lock your pick for Over ${target.over}`)}
                className="w-full rounded-lg px-3 py-2 text-[12px] font-medium text-center cursor-pointer transition-colors duration-150"
                style={{
                  backgroundColor: 'var(--info-bg)',
                  color: 'var(--info-fg)',
                  border: '1px solid var(--info-border)',
                }}
              >
                Sign in to lock your pick for Over {target.over}
              </button>
            )}

            {/* 3 Option Rows */}
            <div className="space-y-2" role="radiogroup" aria-label="Predicted runs for open over">
              {PREDICTION_BUCKETS.map((bucket) => {
                const cnt =
                  data?.crowd && data.crowd.over === target.over
                    ? (data.crowd.counts[bucket] ?? 0)
                    : 0;
                const pct = crowdTotal > 0 ? Math.round((cnt / crowdTotal) * 100) : 0;
                const isPicked = existing?.bucket === bucket;
                const isSelected = selected === bucket && !existing;
                const active = isPicked || isSelected;
                const meta = BUCKET_META[bucket];

                return (
                  <button
                    key={bucket}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={Boolean(existing) && !isPicked}
                    onClick={() => handleBucketClick(bucket)}
                    className="w-full text-left rounded-lg border px-3 py-2.5 flex items-center gap-3 transition-colors duration-150 cursor-pointer disabled:cursor-default disabled:opacity-65"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--info-bg)',
                            borderColor: 'var(--brand)',
                          }
                        : {
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    <div className="min-w-[78px] shrink-0">
                      <div className="text-[13px] font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                        <span>{meta.title}</span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden="true" />}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {isPicked ? 'Your pick' : meta.sub}
                      </div>
                    </div>

                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-muted)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: active ? 'var(--brand)' : 'var(--border-strong)',
                        }}
                      />
                    </div>

                    <span className="tnum text-[12px] font-semibold w-9 text-right shrink-0" style={{ color: active ? 'var(--brand)' : 'var(--text-primary)' }}>
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>

            {existing ? (
              <div
                className="rounded-lg px-3 py-2 text-[12px] font-medium"
                style={{ backgroundColor: 'var(--info-bg)', color: 'var(--info-fg)', border: '1px solid var(--info-border)' }}
              >
                Locked <strong className="tnum">{existing.bucket}</strong> for Over {existing.overNumber}. Scores update after the over ends.
              </div>
            ) : user ? (
              <button
                type="button"
                disabled={!selected || submit.isPending}
                onClick={() => selected && submit.mutate(selected)}
                className="btn-brand w-full min-h-[40px] text-[12.5px] font-semibold disabled:opacity-45 cursor-pointer"
              >
                {submit.isPending
                  ? 'Locking pick…'
                  : selected
                    ? `Lock in ${selected} runs`
                    : 'Select a range above'}
              </button>
            ) : null}

            {safeMsg && (
              <p
                role="status"
                className="rounded-lg px-3 py-2 text-[12px] font-medium"
                style={{
                  backgroundColor: safeMsg.kind === 'ok' ? 'var(--live-green-soft)' : 'var(--danger-soft)',
                  color: safeMsg.kind === 'ok' ? 'var(--live-green-text)' : 'var(--danger)',
                }}
              >
                {safeMsg.text}
              </p>
            )}

            {crowdTotal === 0 && (
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                No picks submitted for Over {target.over} yet.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Compact Row 1: Your Picks This Match */}
      <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-muted)' }}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Your Picks This Match
          </h4>
          {user && onOpenProfile ? (
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open full prediction history"
              className="inline-flex items-center gap-0.5 text-[11px] font-medium cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              History <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          )}
        </div>

        {!user ? (
          <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Sign in to track your over picks and points.
          </p>
        ) : !data || data.myPredictions.length === 0 ? (
          <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            No picks recorded yet. Pick an over above.
          </p>
        ) : (
          <div className="space-y-1">
            {data.myPredictions.slice(0, 3).map((p) => {
              const pts = p.pointsAwarded ?? 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 text-[12px] py-0.5"
                >
                  <span className="tnum font-medium" style={{ color: 'var(--text-primary)' }}>
                    I{p.innings}.Ov{p.overNumber} · {p.bucket}
                  </span>
                  <span
                    className="tnum text-[11px] font-bold"
                    style={{
                      color:
                        p.status === 'pending' || p.status === 'void'
                          ? 'var(--text-muted)'
                          : pts === 10
                            ? 'var(--live-green-text)'
                            : pts === 3
                              ? 'var(--warning)'
                              : 'var(--text-secondary)',
                    }}
                  >
                    {p.status === 'pending' ? 'Open' : p.status === 'void' ? 'Void' : `+${pts}`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Row 2: Top 3 Standings */}
      <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-muted)' }}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Top 3 Standings
          </h4>
          {onJumpToRanks && (
            <button
              type="button"
              onClick={onJumpToRanks}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--brand)' }}
            >
              View all <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {top3.length === 0 ? (
          <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Standings update after the first predicted over finishes.
          </p>
        ) : (
          <div className="space-y-1">
            {top3.map((entry) => {
              const isMe = user?.id === entry.userId;
              return (
                <button
                  key={entry.userId}
                  type="button"
                  onClick={onJumpToRanks}
                  className="w-full flex items-center justify-between gap-2 text-[12px] py-0.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="tnum font-bold w-3.5 text-center" style={{ color: 'var(--text-muted)' }}>
                      {entry.rank}
                    </span>
                    <span className="truncate font-medium" style={{ color: isMe ? 'var(--brand)' : 'var(--text-primary)' }}>
                      {entry.name}
                      {isMe ? ' (you)' : ''}
                    </span>
                  </div>
                  <span className="tnum font-bold shrink-0" style={{ color: 'var(--text-primary)' }}>
                    {entry.totalPoints} pts
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
