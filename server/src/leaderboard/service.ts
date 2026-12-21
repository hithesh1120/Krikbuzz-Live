import type { Pool } from 'pg';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  exactHits: number;
  closeHits: number;
  totalPredictions: number;
}

export interface LeaderboardResponse {
  matchId: string;
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
}

interface LeaderboardRow {
  user_id: string;
  name: string;
  total_points: number;
  exact_hits: number;
  close_hits: number;
  total_predictions: number;
}

export async function getLeaderboard(
  pool: Pool,
  matchId: string,
  currentUserId?: string | null,
): Promise<LeaderboardResponse> {
  const { rows } = await pool.query<LeaderboardRow>(
    `SELECT
       ps.user_id,
       u.name,
       COALESCE(SUM(ps.points), 0)::int AS total_points,
       COUNT(*) FILTER (WHERE ps.outcome = 'exact')::int AS exact_hits,
       COUNT(*) FILTER (WHERE ps.outcome = 'adjacent')::int AS close_hits,
       COUNT(*) FILTER (WHERE ps.outcome <> 'void')::int AS total_predictions
     FROM prediction_scores ps
     JOIN users u ON u.id = ps.user_id
     WHERE ps.match_id = $1
     GROUP BY ps.user_id, u.name
     ORDER BY
       total_points DESC,
       exact_hits DESC,
       MAX(ps.scored_at) ASC,
       u.name ASC`,
    [matchId],
  );

  const entries: LeaderboardEntry[] = rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.user_id,
    name: row.name,
    totalPoints: row.total_points,
    exactHits: row.exact_hits,
    closeHits: row.close_hits,
    totalPredictions: row.total_predictions,
  }));

  const currentUser = currentUserId
    ? entries.find((e) => e.userId === currentUserId) ?? null
    : null;

  return { matchId, entries, currentUser };
}
