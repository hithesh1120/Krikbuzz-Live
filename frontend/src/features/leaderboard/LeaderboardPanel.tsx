import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../app/AuthContext';
import { api } from '../../lib/api';

interface LeaderboardPanelProps {
  matchId: string;
}

export function LeaderboardPanel({ matchId }: LeaderboardPanelProps) {
  const { user } = useAuth();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['leaderboard', matchId, user?.id ?? 'anon'],
    queryFn: () => api.getLeaderboard(matchId),
    refetchInterval: 8000,
  });

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2.5">
        <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          Standings
        </h3>
        {data?.currentUser && (
          <span className="text-[12px] tnum font-semibold" style={{ color: 'var(--brand)' }}>
            #{data.currentUser.rank} · {data.currentUser.totalPoints} pts
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="py-4 text-[12px]" style={{ color: 'var(--text-muted)' }}>Loading standings…</p>
      ) : isError ? (
        <p className="py-4 text-[12px]" style={{ color: 'var(--danger)' }}>Could not load standings.</p>
      ) : !data || data.entries.length === 0 ? (
        <p className="py-4 text-[12px]" style={{ color: 'var(--text-muted)' }}>
          No scored predictions yet. Standings update after the first predicted over finishes.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b text-left text-[11px] font-medium uppercase tracking-wider" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Fan</th>
                <th className="py-2 px-1 text-right">Hit</th>
                <th className="py-2 pl-2 text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {data.entries.map((entry) => {
                const isMe = user?.id === entry.userId;
                return (
                  <tr key={entry.userId} style={{ borderColor: 'var(--border)', backgroundColor: isMe ? 'var(--info-bg)' : undefined }}>
                    <td className="py-2 pr-2 tnum font-semibold" style={{ color: 'var(--text-muted)' }}>{entry.rank}</td>
                    <td className="py-2 pr-2 font-medium truncate max-w-[140px]" style={{ color: 'var(--text-primary)' }}>
                      {entry.name}{isMe ? ' (you)' : ''}
                    </td>
                    <td className="py-2 px-1 text-right tnum" style={{ color: 'var(--text-muted)' }}>
                      {entry.exactHits}/{entry.totalPredictions}
                    </td>
                    <td className="py-2 pl-2 text-right tnum font-bold" style={{ color: 'var(--brand)' }}>
                      {entry.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
