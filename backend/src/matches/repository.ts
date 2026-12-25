import type { Pool, PoolClient } from 'pg';
import type {
  BallRecord,
  CommentarySource,
  ExtraType,
  InningsState,
  InningsSummaryRecord,
  MatchListItem,
  MatchSnapshot,
  MatchStateJson,
  MatchStatus,
  PlayerRecord,
  PlayerRole,
  PredictionTarget,
  ScoreSnapshot,
  WicketType,
} from '@krikbuzz/shared';
import { withTransaction } from '../database/tx.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  AWAY_TEAM,
  DEMO_MATCH_ID,
  DEMO_MATCH_TITLE,
  DEMO_PLAYERS,
  HOME_TEAM,
  createInitialMatchState,
} from './seedData.js';

interface MatchRow {
  id: string;
  title: string;
  home_team_id: string;
  home_team_name: string;
  away_team_id: string;
  away_team_name: string;
  status: MatchStatus;
  is_simulated: boolean;
  max_overs: number;
  current_cycle: number;
  current_innings: 1 | 2;
  next_seq: string;
  state_json: MatchStateJson;
  updated_at: Date;
}

interface PlayerRow {
  id: string;
  match_id: string;
  team_id: string;
  display_name: string;
  role: PlayerRole;
  batting_order: number;
  is_captain: boolean;
}

interface BallRow {
  id: string;
  match_id: string;
  seq: string;
  cycle_number: number;
  innings: 1 | 2;
  over_number: number;
  ball_in_over: number;
  striker_id: string;
  striker_name: string;
  non_striker_id: string;
  non_striker_name: string;
  bowler_id: string;
  bowler_name: string;
  runs_off_bat: number;
  runs_extras: number;
  total_runs: number;
  extra_type: ExtraType | null;
  is_legal: boolean;
  is_free_hit: boolean;
  is_wicket: boolean;
  wicket_type: WicketType | null;
  dismissed_player_id: string | null;
  dismissed_player_name: string | null;
  score_snapshot: ScoreSnapshot;
  commentary_text: string;
  commentary_source: CommentarySource;
  created_at: Date;
}

interface SummaryRow {
  cycle_number: number;
  innings: 1 | 2;
  summary_text: string;
  highlights: [string, string, string];
  stats: Record<string, unknown>;
  source: CommentarySource;
  created_at: Date;
}

function activeInnings(state: MatchStateJson, currentInnings: 1 | 2): InningsState {
  if (currentInnings === 2 && state.innings2) {
    return state.innings2;
  }
  return state.innings1;
}

function buildScoreSnapshot(row: MatchRow): ScoreSnapshot {
  const inn = activeInnings(row.state_json, row.current_innings);
  const striker = inn.batters[inn.strikerId];
  const nonStriker = inn.batters[inn.nonStrikerId];
  const bowler = inn.bowlers[inn.bowlerId];

  return {
    cycleNumber: row.current_cycle,
    innings: inn.innings,
    battingTeamId: inn.battingTeamId,
    battingTeamName: inn.battingTeamName,
    bowlingTeamId: inn.bowlingTeamId,
    bowlingTeamName: inn.bowlingTeamName,
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: inn.overs,
    runRate: inn.runRate,
    requiredRunRate: inn.requiredRunRate,
    target: inn.target,
    isFreeHit: inn.isFreeHit,
    extras: inn.extras,
    strikerId: inn.strikerId,
    strikerName: striker?.name ?? inn.strikerId,
    nonStrikerId: inn.nonStrikerId,
    nonStrikerName: nonStriker?.name ?? inn.nonStrikerId,
    bowlerId: inn.bowlerId,
    bowlerName: bowler?.name ?? inn.bowlerId,
  };
}

function mapBallRow(row: BallRow): BallRecord {
  return {
    id: row.id,
    matchId: row.match_id,
    seq: Number(row.seq),
    cycleNumber: row.cycle_number,
    innings: row.innings,
    overNumber: row.over_number,
    ballInOver: row.ball_in_over,
    strikerId: row.striker_id,
    strikerName: row.striker_name,
    nonStrikerId: row.non_striker_id,
    nonStrikerName: row.non_striker_name,
    bowlerId: row.bowler_id,
    bowlerName: row.bowler_name,
    runsOffBat: row.runs_off_bat,
    runsExtras: row.runs_extras,
    totalRuns: row.total_runs,
    extraType: row.extra_type,
    isLegal: row.is_legal,
    isFreeHit: row.is_free_hit,
    isWicket: row.is_wicket,
    wicketType: row.wicket_type,
    dismissedPlayerId: row.dismissed_player_id,
    dismissedPlayerName: row.dismissed_player_name,
    scoreSnapshot: row.score_snapshot,
    commentaryText: row.commentary_text,
    commentarySource: row.commentary_source,
    createdAt: row.created_at.toISOString(),
  };
}

function mapMatchListItem(row: MatchRow): MatchListItem {
  return {
    id: row.id,
    title: row.title,
    homeTeamId: row.home_team_id,
    homeTeamName: row.home_team_name,
    awayTeamId: row.away_team_id,
    awayTeamName: row.away_team_name,
    status: row.status,
    isSimulated: row.is_simulated,
    maxOvers: row.max_overs,
    currentCycle: row.current_cycle,
    currentInnings: row.current_innings,
    lastSeq: Math.max(0, Number(row.next_seq) - 1),
    scoreSnapshot: buildScoreSnapshot(row),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function computePredictionTarget(row: MatchRow): PredictionTarget | null {
  const inn = activeInnings(row.state_json, row.current_innings);
  const currentOverNumber = Math.floor(inn.legalBalls / 6) + 1;
  const overInProgress = inn.currentOverLegalBalls > 0 || inn.currentOverBalls.length > 0;

  if (!overInProgress && inn.legalBalls === 0 && !inn.completed) {
    return {
      cycleNumber: row.current_cycle,
      innings: inn.innings,
      over: 1,
      isOpen: true,
      reason: `Innings ${inn.innings}, over 1 has not started yet.`,
    };
  }

  if (inn.innings === 1) {
    if (currentOverNumber < row.max_overs && !inn.completed) {
      return {
        cycleNumber: row.current_cycle,
        innings: 1,
        over: currentOverNumber + 1,
        isOpen: true,
        reason: `Open while innings 1, over ${currentOverNumber} is in progress.`,
      };
    }
    return {
      cycleNumber: row.current_cycle,
      innings: 2,
      over: 1,
      isOpen: true,
      reason: 'Final over of innings 1 — predict innings 2, over 1.',
    };
  }

  if (currentOverNumber < row.max_overs && !inn.completed) {
    return {
      cycleNumber: row.current_cycle,
      innings: 2,
      over: currentOverNumber + 1,
      isOpen: true,
      reason: `Open while innings 2, over ${currentOverNumber} is in progress.`,
    };
  }

  return null;
}

export async function ensureDemoMatchSeeded(
  pool: Pool,
  maxOvers: number = 5,
): Promise<'seeded' | 'exists'> {
  return withTransaction(pool, async (client: PoolClient) => {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM matches WHERE id = $1`,
      [DEMO_MATCH_ID],
    );
    if (existing.rows[0]) {
      return 'exists';
    }

    const initialState = createInitialMatchState(DEMO_PLAYERS, 'DCB');

    await client.query(
      `INSERT INTO matches (
         id, title, home_team_id, home_team_name, away_team_id, away_team_name,
         status, is_simulated, max_overs, current_cycle, current_innings, next_seq, state_json
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'live', TRUE, $7, 1, 1, 1, $8::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        DEMO_MATCH_ID,
        DEMO_MATCH_TITLE,
        HOME_TEAM.id,
        HOME_TEAM.name,
        AWAY_TEAM.id,
        AWAY_TEAM.name,
        maxOvers,
        JSON.stringify(initialState),
      ],
    );

    for (const player of DEMO_PLAYERS) {
      await client.query(
        `INSERT INTO players (id, match_id, team_id, display_name, role, batting_order, is_captain)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          player.id,
          DEMO_MATCH_ID,
          player.teamId,
          player.displayName,
          player.role,
          player.battingOrder,
          player.isCaptain,
        ],
      );
    }

    return 'seeded';
  });
}

export async function listMatches(pool: Pool): Promise<MatchListItem[]> {
  const { rows } = await pool.query<MatchRow>(
    `SELECT * FROM matches ORDER BY (id = 'demo') DESC, created_at ASC`,
  );
  return rows.map(mapMatchListItem);
}

export async function matchExists(pool: Pool, matchId: string): Promise<boolean> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM matches WHERE id = $1`,
    [matchId],
  );
  return Boolean(rows[0]);
}

const BALL_SELECT = `
  SELECT
    b.id,
    b.match_id,
    b.seq,
    b.cycle_number,
    b.innings,
    b.over_number,
    b.ball_in_over,
    b.striker_id,
    ps.display_name AS striker_name,
    b.non_striker_id,
    pn.display_name AS non_striker_name,
    b.bowler_id,
    pb.display_name AS bowler_name,
    b.runs_off_bat,
    b.runs_extras,
    b.total_runs,
    b.extra_type,
    b.is_legal,
    b.is_free_hit,
    b.is_wicket,
    b.wicket_type,
    b.dismissed_player_id,
    pd.display_name AS dismissed_player_name,
    b.score_snapshot,
    b.commentary_text,
    b.commentary_source,
    b.created_at
  FROM balls b
  JOIN players ps ON ps.id = b.striker_id
  JOIN players pn ON pn.id = b.non_striker_id
  JOIN players pb ON pb.id = b.bowler_id
  LEFT JOIN players pd ON pd.id = b.dismissed_player_id
`;

/**
 * Returns persisted balls across ALL cycles with global seq > since in strict ascending order.
 * Never filters by current_cycle.
 */
export async function getBallsSince(
  pool: Pool,
  matchId: string,
  since: number,
  limit: number = 500,
): Promise<BallRecord[]> {
  const exists = await matchExists(pool, matchId);
  if (!exists) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const safeLimit = Math.max(1, Math.min(2000, limit));
  const { rows } = await pool.query<BallRow>(
    `${BALL_SELECT}
     WHERE b.match_id = $1 AND b.seq > $2
     ORDER BY b.seq ASC
     LIMIT $3`,
    [matchId, since, safeLimit],
  );
  return rows.map(mapBallRow);
}

export async function getMatchSnapshot(pool: Pool, matchId: string): Promise<MatchSnapshot> {
  const { rows } = await pool.query<MatchRow>(
    `SELECT * FROM matches WHERE id = $1`,
    [matchId],
  );
  const match = rows[0];
  if (!match) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const [playersRes, recentBallsRes, summariesRes] = await Promise.all([
    pool.query<PlayerRow>(
      `SELECT id, match_id, team_id, display_name, role, batting_order, is_captain
       FROM players
       WHERE match_id = $1
       ORDER BY team_id ASC, batting_order ASC`,
      [matchId],
    ),
    pool.query<BallRow>(
      `${BALL_SELECT}
       WHERE b.match_id = $1 AND b.cycle_number = $2
       ORDER BY b.seq ASC
       LIMIT 300`,
      [matchId, match.current_cycle],
    ),
    pool.query<SummaryRow>(
      `SELECT cycle_number, innings, summary_text, highlights, stats, source, created_at
       FROM innings_summaries
       WHERE match_id = $1 AND cycle_number = $2
       ORDER BY innings ASC`,
      [matchId, match.current_cycle],
    ),
  ]);

  const players: PlayerRecord[] = playersRes.rows.map((p) => ({
    id: p.id,
    matchId: p.match_id,
    teamId: p.team_id,
    displayName: p.display_name,
    role: p.role,
    battingOrder: p.batting_order,
    isCaptain: p.is_captain,
  }));

  const inningsSummaries: InningsSummaryRecord[] = summariesRes.rows.map((s) => ({
    cycleNumber: s.cycle_number,
    innings: s.innings,
    summaryText: s.summary_text,
    highlights: s.highlights,
    stats: s.stats,
    source: s.source,
    createdAt: s.created_at.toISOString(),
  }));

  return {
    ...mapMatchListItem(match),
    players,
    state: match.state_json,
    recentBalls: recentBallsRes.rows.map(mapBallRow),
    predictionTarget: computePredictionTarget(match),
    inningsSummaries,
  };
}
