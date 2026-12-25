import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Trophy } from 'lucide-react';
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

  // BUG FIX: Clear stale feedback & selection immediately when user or open over/innings/cycle changes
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

  // Never render a stale "Prediction saved" banner if signed out or no pick exists for this over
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
    <div className="flex flex-col gap-4 h-full">
      {user && onOpenProfile && (
        <div
          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs"
          style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' }}
        >
          <span className="truncate">
            Playing as <strong style={{ color: 'var(--text-primary)' }}>{user.name}</strong>
          </span>
          <button
            type="button"
            onClick={onOpenProfile}
            className="font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
            style={{ color: 'var(--brand)' }}
          >
            History
          </button>
        </div>
      )}

      {/* Prediction Picker */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
          <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Predict next over
          </h3>
          <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
            +10 exact · +3 close
          </span>
        </div>

        {isLoading ? (
          <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            Checking open over…
          </p>
        ) : isError ? (
          <p className="py-4 text-xs" style={{ color: 'var(--danger)' }}>
            Unable to load predictions.
          </p>
        ) : !target ? (
          <div
            className="rounded-lg border p-3.5 mt-2 text-xs leading-relaxed"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            No upcoming over open right now. Next prediction window opens at the start of the next innings.
          </div>
        ) : (
          <div className="space-y-2.5 mt-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                Open: <strong style={{ color: 'var(--text-primary)' }}>Inn {target.innings}, Over {target.over}</strong>
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {crowdTotal} {crowdTotal === 1 ? 'pick' : 'picks'}
              </span>
            </div>

            {!user && (
              <p className="text-[11px]" style={{ color: 'var(--brand)' }}>
                Sign in to lock your pick for Over {target.over}
              </p>
            )}

            {/* Always render the 3 visual prediction buckets with live crowd percentage bars */}
            <div className="space-y-2" role="radiogroup" aria-label="Predicted runs for open over">
              {PREDICTION_BUCKETS.map((bucket) => {
                const cnt =
                  data?.crowd && data.crowd.over === target.over
                    ? (data.crowd.counts[bucket] ?? 0)
                    : 0;
                const pct = crowdTotal > 0 ? Math.round((cnt / crowdTotal) * 100) : 0;
                const isPicked = existing?.bucket === bucket;
                const isSelected = selected === bucket && !existing;
                const meta = BUCKET_META[bucket];

                return (
                  <button
                    key={bucket}
                    type="button"
                    role="radio"
                    aria-checked={isPicked || isSelected}
                    disabled={Boolean(existing) && !isPicked}
                    onClick={() => handleBucketClick(bucket)}
                    className="w-full text-left rounded-xl border px-3 py-2.5 transition-all cursor-pointer disabled:cursor-default disabled:opacity-65 hover:border-[var(--brand)]"
                    style={
                      isPicked || isSelected
                        ? {
                            backgroundColor: 'var(--brand-soft)',
                            borderColor: 'var(--brand)',
                          }
                        : {
                            backgroundColor: 'var(--bg-muted)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {meta.title}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {isPicked ? 'Your pick' : meta.sub}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold" style={{ color: isPicked || isSelected ? 'var(--brand)' : 'var(--text-secondary)' }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isPicked || isSelected ? 'var(--brand)' : 'var(--border-strong)',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {existing ? (
              <div
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--text-primary)' }}
              >
                Locked <strong className="font-mono">{existing.bucket}</strong> for Over {existing.overNumber}. Scores update after the over ends.
              </div>
            ) : user ? (
              <button
                type="button"
                disabled={!selected || submit.isPending}
                onClick={() => selected && submit.mutate(selected)}
                className="btn-brand w-full min-h-[44px] lg:min-h-[40px] rounded-lg text-xs font-bold disabled:opacity-45 cursor-pointer"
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
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: safeMsg.kind === 'ok' ? 'var(--brand-soft)' : 'var(--danger-soft)',
                  color: safeMsg.kind === 'ok' ? 'var(--brand)' : 'var(--danger)',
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

      {/* Your Picks This Match */}
      <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Your Picks This Match
          </h4>
          {user && data && data.myPredictions.length > 0 && (
            <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {data.myPredictions.length} total
            </span>
          )}
        </div>

        {!user ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Sign in to track your over picks and points.
          </p>
        ) : !data || data.myPredictions.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            No picks recorded yet. Pick an over above to enter.
          </p>
        ) : (
          <div className="space-y-1.5">
            {data.myPredictions.slice(0, 5).map((p) => {
              const pts = p.pointsAwarded ?? 0;
              const badgeStyle =
                p.status === 'pending'
                  ? { backgroundColor: 'var(--bg-muted)', color: 'var(--text-muted)' }
                  : p.status === 'void'
                    ? { backgroundColor: 'var(--bg-muted)', color: 'var(--text-muted)' }
                    : pts === 10
                      ? { backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }
                      : pts === 3
                        ? { backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }
                        : { backgroundColor: 'var(--bg-muted)', color: 'var(--text-secondary)' };
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg"
                  style={{ backgroundColor: 'var(--bg-muted)' }}
                >
                  <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                    I{p.innings}.Ov{p.overNumber}
                  </span>
                  <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {p.bucket}
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {p.status === 'pending' ? 'Open' : p.status === 'void' ? 'Void' : `${p.actualRuns}r`}
                  </span>
                  <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded" style={badgeStyle}>
                    {p.status === 'pending' ? '…' : p.status === 'void' ? '0' : `+${pts}`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top 3 Leaderboard Teaser */}
      <div className="mt-auto pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between">
          <h4 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--ball-six-bg)' }} aria-hidden="true" />
            Top 3 Standings
          </h4>
          {onJumpToRanks && (
            <button
              type="button"
              onClick={onJumpToRanks}
              className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--brand)' }}
            >
              View all <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {top3.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Standings update as soon as the first predicted over finishes.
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
                  className="w-full flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: isMe ? 'var(--brand-soft)' : 'var(--bg-muted)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold w-4 text-center" style={{ color: entry.rank === 1 ? 'var(--ball-six-bg)' : 'var(--text-muted)' }}>
                      {entry.rank}
                    </span>
                    <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                      {entry.name}
                      {isMe ? ' (you)' : ''}
                    </span>
                  </div>
                  <span className="font-mono font-bold shrink-0" style={{ color: 'var(--brand)' }}>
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
