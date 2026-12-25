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
        className="w-full max-w-sm h-dvh overflow-y-auto flex flex-col border-l"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
      >
        <div className="px-4 sm:px-5 py-4 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
          <div className="min-w-0">
            <h2 id="profile-drawer-title" className="text-base font-bold truncate">{user.name}</h2>
            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
              {user.email} · {user.role}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="min-w-[40px] min-h-[40px] sm:min-w-[38px] sm:min-h-[38px] shrink-0 flex items-center justify-center rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 flex-1">
          <div className="grid grid-cols-3 rounded-lg border divide-x" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)' }}>
            <div className="p-3 text-center">
              <div className="tnum text-lg font-bold">{stats ? `#${stats.rank}` : '—'}</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Rank</div>
            </div>
            <div className="p-3 text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="tnum text-lg font-bold" style={{ color: 'var(--brand)' }}>{stats?.totalPoints ?? 0}</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Points</div>
            </div>
            <div className="p-3 text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="tnum text-lg font-bold">{stats ? `${stats.exactHits}/${stats.totalPredictions}` : '0/0'}</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Exact</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
              Prediction History
            </h3>
            {predsQuery.isLoading ? (
              <p className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>Loading…</p>
            ) : history.length === 0 ? (
              <p className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>No predictions submitted yet.</p>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full text-[11px] sm:text-xs">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pr-2 font-medium">Over</th>
                    <th className="py-2 px-1 font-medium">Pick</th>
                    <th className="py-2 px-1 font-medium text-right">Runs</th>
                    <th className="py-2 pl-2 font-medium text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {history.slice(0, 15).map((p) => (
                    <tr key={p.id} style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2 pr-2 tnum whitespace-nowrap">M{p.cycleNumber} · I{p.innings}.{p.overNumber}</td>
                      <td className="py-2 px-1 tnum whitespace-nowrap">{p.bucket}</td>
                      <td className="py-2 px-1 tnum text-right" style={{ color: 'var(--text-muted)' }}>
                        {p.status === 'pending' ? 'Open' : p.status === 'void' ? 'Void' : p.actualRuns}
                      </td>
                      <td className="py-2 pl-2 tnum font-bold text-right">
                        {p.status === 'pending' ? '—' : p.pointsAwarded}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t safe-bottom" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => void logout().then(onClose)}
            className="w-full min-h-[42px] rounded-lg border flex items-center justify-center gap-2 text-sm font-semibold"
            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
