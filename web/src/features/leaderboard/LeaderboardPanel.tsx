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
      <div className="flex items-baseline justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-sm font-bold">Prediction standings</h2>
        {data?.currentUser && (
          <span className="text-xs font-mono-num" style={{ color: 'var(--accent-forest)' }}>
            You: #{data.currentUser.rank} ({data.currentUser.totalPoints} pts)
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="py-5 text-xs" style={{ color: 'var(--text-muted)' }}>Loading standings…</p>
      ) : isError ? (
        <p className="py-5 text-xs" style={{ color: 'var(--accent-crimson)' }}>Unable to load standings.</p>
      ) : !data || data.entries.length === 0 ? (
        <p className="py-5 text-xs" style={{ color: 'var(--text-muted)' }}>
          No predictions have been scored yet. Rankings appear after the first predicted over completes.
        </p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              <th className="py-2 pr-2 font-medium">#</th>
              <th className="py-2 pr-2 font-medium">Fan</th>
              <th className="py-2 px-1.5 text-right font-medium">Exact</th>
              <th className="py-2 px-1.5 text-right font-medium">Close</th>
              <th className="py-2 pl-2 text-right font-medium">Pts</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
            {data.entries.map((entry) => {
              const isMe = user?.id === entry.userId;
              return (
                <tr
                  key={entry.userId}
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: isMe ? 'var(--accent-forest-soft)' : undefined,
                  }}
                >
                  <td className="py-2.5 pr-2 font-mono-num font-semibold">{entry.rank}</td>
                  <td className="py-2.5 pr-2 font-medium truncate max-w-[140px]">
                    {entry.name}{isMe ? ' (you)' : ''}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {entry.exactHits}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {entry.closeHits}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono-num font-semibold" style={{ color: 'var(--accent-forest)' }}>
                    {entry.totalPoints}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <p className="mt-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        Ties break by exact hits, then earliest scored timestamp, then name.
      </p>
    </div>
  );
}
