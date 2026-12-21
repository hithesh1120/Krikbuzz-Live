import { useQuery } from '@tanstack/react-query';
import { LogOut, X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { api } from '../../lib/api';

interface ProfileDrawerProps {
  open: boolean;
  matchId: string;
  onClose: () => void;
}

export function ProfileDrawer({ open, matchId, onClose }: ProfileDrawerProps) {
  const { user, logout } = useAuth();

  const predsQuery = useQuery({
    queryKey: ['predictions', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getPredictionState(matchId),
    enabled: open && Boolean(user),
  });

  const lbQuery = useQuery({
    queryKey: ['leaderboard', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getLeaderboard(matchId),
    enabled: open && Boolean(user),
  });

  if (!open || !user) return null;

  const stats = lbQuery.data?.currentUser;
  const history = predsQuery.data?.myPredictions ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-sm h-full overflow-y-auto flex flex-col border-l"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2 id="profile-drawer-title" className="text-lg font-bold leading-tight">
              {user.name}
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {user.email} · {user.role === 'admin' ? 'Administrator' : 'Fan account'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile panel"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border rounded"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 flex-1">
          <div className="grid grid-cols-3 border divide-x" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="p-3 text-center">
              <div className="font-mono-num text-lg font-semibold">
                {stats ? `#${stats.rank}` : '—'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Rank</div>
            </div>
            <div className="p-3 text-center" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="font-mono-num text-lg font-semibold" style={{ color: 'var(--accent-forest)' }}>
                {stats?.totalPoints ?? 0}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Points</div>
            </div>
            <div className="p-3 text-center" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="font-mono-num text-lg font-semibold">
                {stats ? `${stats.exactHits}/${stats.totalPredictions}` : '0/0'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Exact</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider pb-2 border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              Prediction History
            </h3>
            {predsQuery.isLoading ? (
              <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>Loading history…</p>
            ) : history.length === 0 ? (
              <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                You haven&apos;t submitted any predictions in this match yet.
              </p>
            ) : (
              <table className="w-full text-xs mt-1">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                    <th className="py-2 font-medium">Over</th>
                    <th className="py-2 font-medium">Pick</th>
                    <th className="py-2 font-medium text-right">Result</th>
                    <th className="py-2 font-medium text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {history.slice(0, 15).map((p) => (
                    <tr key={p.id} style={{ borderColor: 'var(--border-hairline)' }}>
                      <td className="py-2 font-mono-num">C{p.cycleNumber} · I{p.innings}.{p.overNumber}</td>
                      <td className="py-2 font-mono-num">{p.bucket}</td>
                      <td className="py-2 font-mono-num text-right" style={{ color: 'var(--text-muted)' }}>
                        {p.status === 'pending' ? 'Pending' : p.status === 'void' ? 'Void' : `${p.actualRuns} runs`}
                      </td>
                      <td className="py-2 font-mono-num font-semibold text-right">
                        {p.status === 'pending' ? '—' : p.pointsAwarded}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="p-4 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            type="button"
            onClick={() => {
              void logout().then(onClose);
            }}
            className="w-full min-h-[44px] border rounded flex items-center justify-center gap-2 text-sm font-semibold"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-crimson)' }}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
