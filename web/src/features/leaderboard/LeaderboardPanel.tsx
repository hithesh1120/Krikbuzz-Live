import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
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
    <section className="surface-card rounded-xl overflow-hidden" aria-label="Prediction leaderboard">
      <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="font-display text-xl font-bold uppercase tracking-wide flex items-center gap-1.5">
          <Trophy className="w-4 h-4" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
          Leaderboard
        </h2>
        {data?.currentUser && (
          <span className="font-mono-num text-[11px]" style={{ color: 'var(--accent-turf)' }}>
            You: #{data.currentUser.rank} ({data.currentUser.totalPoints} pts)
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>Loading rankings…</p>
      ) : isError ? (
        <p className="p-6 text-center text-xs" style={{ color: 'var(--accent-crimson)' }}>Could not load leaderboard.</p>
      ) : !data || data.entries.length === 0 ? (
        <p className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          No scored predictions yet. Make a pick in Predict to climb the board.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th className="py-2 px-4 font-semibold">#</th>
                <th className="py-2 px-2 font-semibold">Fan</th>
                <th className="py-2 px-2 text-right font-semibold">Exact</th>
                <th className="py-2 px-2 text-right font-semibold">Close</th>
                <th className="py-2 px-4 text-right font-semibold">Pts</th>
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
                      backgroundColor: isMe ? 'var(--accent-turf-soft)' : undefined,
                    }}
                  >
                    <td className="py-2.5 px-4 font-mono-num font-bold">{entry.rank}</td>
                    <td className="py-2.5 px-2 font-semibold truncate max-w-[140px]">
                      {entry.name} {isMe && <span className="text-[10px]" style={{ color: 'var(--accent-turf)' }}>(you)</span>}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {entry.exactHits}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {entry.closeHits}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-bold" style={{ color: 'var(--accent-turf)' }}>
                      {entry.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
