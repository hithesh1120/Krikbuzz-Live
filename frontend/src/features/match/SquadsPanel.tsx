import type { MatchSnapshot, PlayerRole } from '@krikbuzz/shared';
import { TeamBadge } from '../../components/TeamBadge';

interface SquadsPanelProps {
  match: MatchSnapshot;
}

const ROLE_LABEL: Record<PlayerRole, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  all_rounder: 'All-rounder',
  wicket_keeper: 'WK-Batter',
};

export function SquadsPanel({ match }: SquadsPanelProps) {
  const homePlayers = match.players
    .filter((p) => p.teamId === match.homeTeamId)
    .sort((a, b) => a.battingOrder - b.battingOrder);
  const awayPlayers = match.players
    .filter((p) => p.teamId === match.awayTeamId)
    .sort((a, b) => a.battingOrder - b.battingOrder);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[
        { id: match.homeTeamId, name: match.homeTeamName, players: homePlayers },
        { id: match.awayTeamId, name: match.awayTeamName, players: awayPlayers },
      ].map((team) => (
        <section key={team.id} className="card overflow-hidden">
          <div
            className="px-3 sm:px-4 py-3 border-b flex items-center gap-2.5"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
          >
            <TeamBadge teamId={team.id} size={26} />
            <h3 className="text-sm font-bold truncate">{team.name}</h3>
          </div>
          <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {team.players.map((p) => (
              <li
                key={p.id}
                className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="min-w-0 truncate">
                  <span className="font-medium">
                    {p.displayName}
                    {p.isCaptain ? ' (c)' : ''}
                    {p.role === 'wicket_keeper' ? ' (wk)' : ''}
                  </span>
                </div>
                <span className="text-xs shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {ROLE_LABEL[p.role]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
