import type { Pool, PoolClient } from 'pg';
import {
  scorePredictionBucket,
  type MatchStateJson,
  type MatchStatus,
  type PredictionBucket,
  type PredictionTarget,
} from '@krikbuzz/shared';
import { withTransaction } from '../database/tx.js';
import { getLeaderboard } from '../leaderboard/service.js';
import { computePredictionTarget } from '../matches/repository.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { matchChannel } from '../simulator/deliveryService.js';

export interface PredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  cycleNumber: number;
  innings: 1 | 2;
  overNumber: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number | null;
  status: 'pending' | 'scored' | 'void';
  createdAt: string;
  scoredAt: string | null;
}

export interface CrowdDistribution {
  innings: 1 | 2;
  over: number;
  total: number;
  counts: Record<PredictionBucket, number>;
}

interface MatchRowForPrediction {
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

interface PredictionRow {
  id: string;
  user_id: string;
  match_id: string;
  cycle_number: number;
  innings: 1 | 2;
  over_number: number;
  bucket: PredictionBucket;
  actual_runs: number | null;
  actual_bucket: PredictionBucket | null;
  points_awarded: number | null;
  status: 'pending' | 'scored' | 'void';
  created_at: Date;
  scored_at: Date | null;
}

function mapPredictionRow(row: PredictionRow): PredictionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    matchId: row.match_id,
    cycleNumber: row.cycle_number,
    innings: row.innings,
    overNumber: row.over_number,
    bucket: row.bucket,
    actualRuns: row.actual_runs,
    actualBucket: row.actual_bucket,
    pointsAwarded: row.points_awarded,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    scoredAt: row.scored_at ? row.scored_at.toISOString() : null,
  };
}

export async function submitPrediction(
  pool: Pool,
  input: {
    userId: string;
    matchId: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  },
): Promise<PredictionRecord> {
  return withTransaction(pool, async (client: PoolClient) => {
    // Serialize prediction lock decision against delivery insertion on the same match row
    const matchRes = await client.query<MatchRowForPrediction>(
      `SELECT * FROM matches WHERE id = $1 FOR UPDATE`,
      [input.matchId],
    );
    const match = matchRes.rows[0];
    if (!match) {
      throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    if (input.over < 1 || input.over > match.max_overs) {
      throw new HttpError(400, `Over must be between 1 and ${match.max_overs}`, 'INVALID_OVER');
    }

    // Lock check: any delivery (legal or illegal) persisted for this cycle/innings/over locks it!
    const startedRes = await client.query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM balls
         WHERE match_id = $1
           AND cycle_number = $2
           AND innings = $3
           AND over_number = $4
       ) AS exists`,
      [input.matchId, match.current_cycle, input.innings, input.over],
    );
    if (startedRes.rows[0]?.exists) {
      throw new HttpError(
        409,
        `Innings ${input.innings}, over ${input.over} is locked`,
        'OVER_LOCKED',
      );
    }

    const target = computePredictionTarget(match);
    if (!target || target.innings !== input.innings || target.over !== input.over) {
      throw new HttpError(
        409,
        target
          ? `Only innings ${target.innings}, over ${target.over} is open for predictions`
          : 'No over is currently open for predictions',
        'OVER_NOT_OPEN',
      );
    }

    try {
      const insertRes = await client.query<PredictionRow>(
        `INSERT INTO predictions (
           user_id, match_id, cycle_number, innings, over_number, bucket, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'pending')
         RETURNING *`,
        [
          input.userId,
          input.matchId,
          match.current_cycle,
          input.innings,
          input.over,
          input.bucket,
        ],
      );
      return mapPredictionRow(insertRes.rows[0]!);
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === '23505') {
        throw new HttpError(
          409,
          `You have already predicted innings ${input.innings}, over ${input.over}`,
          'DUPLICATE_PREDICTION',
        );
      }
      throw err;
    }
  });
}

export async function scoreCompletedOver(
  pool: Pool,
  bus: RealtimeBus,
  info: {
    matchId: string;
    cycleNumber: number;
    innings: 1 | 2;
    overNumber: number;
    actualRuns: number;
  },
): Promise<{ scoredCount: number }> {
  const scoredCount = await withTransaction(pool, async (client: PoolClient) => {
    const pendingRes = await client.query<PredictionRow>(
      `SELECT * FROM predictions
       WHERE match_id = $1
         AND cycle_number = $2
         AND innings = $3
         AND over_number = $4
         AND status = 'pending'
       FOR UPDATE`,
      [info.matchId, info.cycleNumber, info.innings, info.overNumber],
    );

    let newlyScored = 0;

    for (const pred of pendingRes.rows) {
      const result = scorePredictionBucket(pred.bucket, info.actualRuns);

      // Idempotent ledger guard: UNIQUE(prediction_id) prevents double scoring forever
      const ledgerInsert = await client.query<{ id: string }>(
        `INSERT INTO prediction_scores (
           prediction_id, match_id, user_id, cycle_number, innings, over_number, points, outcome
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (prediction_id) DO NOTHING
         RETURNING id`,
        [
          pred.id,
          info.matchId,
          pred.user_id,
          info.cycleNumber,
          info.innings,
          info.overNumber,
          result.points,
          result.outcome,
        ],
      );

      if (ledgerInsert.rows.length === 0) {
        continue;
      }

      await client.query(
        `UPDATE predictions
         SET actual_runs = $2,
             actual_bucket = $3,
             points_awarded = $4,
             status = 'scored',
             scored_at = NOW()
         WHERE id = $1`,
        [pred.id, info.actualRuns, result.actualBucket, result.points],
      );
      newlyScored += 1;
    }

    return newlyScored;
  });

  if (scoredCount > 0) {
    const leaderboard = await getLeaderboard(pool, info.matchId);
    const channel = matchChannel(info.matchId);
    await bus
      .publish(
        channel,
        JSON.stringify({
          type: 'prediction_scored',
          matchId: info.matchId,
          cycleNumber: info.cycleNumber,
          innings: info.innings,
          over: info.overNumber,
          actualRuns: info.actualRuns,
          scoredCount,
        }),
      )
      .catch(() => undefined);
    await bus
      .publish(
        channel,
        JSON.stringify({
          type: 'leaderboard',
          matchId: info.matchId,
          entries: leaderboard.entries,
        }),
      )
      .catch(() => undefined);
  }

  return { scoredCount };
}

export async function voidUncompletedPredictionsForInnings(
  pool: Pool,
  info: {
    matchId: string;
    cycleNumber: number;
    innings: 1 | 2;
  },
): Promise<{ voidedCount: number }> {
  const voidedCount = await withTransaction(pool, async (client: PoolClient) => {
    const pendingRes = await client.query<PredictionRow>(
      `SELECT * FROM predictions
       WHERE match_id = $1
         AND cycle_number = $2
         AND innings = $3
         AND status = 'pending'
       FOR UPDATE`,
      [info.matchId, info.cycleNumber, info.innings],
    );

    let count = 0;
    for (const pred of pendingRes.rows) {
      const ledgerInsert = await client.query<{ id: string }>(
        `INSERT INTO prediction_scores (
           prediction_id, match_id, user_id, cycle_number, innings, over_number, points, outcome
         )
         VALUES ($1, $2, $3, $4, $5, $6, 0, 'void')
         ON CONFLICT (prediction_id) DO NOTHING
         RETURNING id`,
        [
          pred.id,
          info.matchId,
          pred.user_id,
          info.cycleNumber,
          info.innings,
          pred.over_number,
        ],
      );
      if (ledgerInsert.rows.length === 0) continue;

      await client.query(
        `UPDATE predictions
         SET status = 'void', points_awarded = 0, scored_at = NOW()
         WHERE id = $1`,
        [pred.id],
      );
      count += 1;
    }
    return count;
  });

  return { voidedCount };
}

export async function getCrowdDistribution(
  pool: Pool,
  matchId: string,
  cycleNumber: number,
  target: PredictionTarget | null,
): Promise<CrowdDistribution | null> {
  if (!target) return null;
  const { rows } = await pool.query<{ bucket: PredictionBucket; count: number }>(
    `SELECT bucket, COUNT(*)::int AS count
     FROM predictions
     WHERE match_id = $1 AND cycle_number = $2 AND innings = $3 AND over_number = $4
     GROUP BY bucket`,
    [matchId, cycleNumber, target.innings, target.over],
  );

  const counts: Record<PredictionBucket, number> = { '0-5': 0, '6-10': 0, '11+': 0 };
  let total = 0;
  for (const row of rows) {
    counts[row.bucket] = row.count;
    total += row.count;
  }
  return { innings: target.innings, over: target.over, total, counts };
}

export async function getPredictionState(
  pool: Pool,
  matchId: string,
  userId?: string | null,
): Promise<{
  target: PredictionTarget | null;
  crowd: CrowdDistribution | null;
  myPredictions: PredictionRecord[];
}> {
  const matchRes = await pool.query<MatchRowForPrediction>(
    `SELECT * FROM matches WHERE id = $1`,
    [matchId],
  );
  const match = matchRes.rows[0];
  if (!match) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const target = computePredictionTarget(match);
  const crowd = await getCrowdDistribution(pool, matchId, match.current_cycle, target);

  let myPredictions: PredictionRecord[] = [];
  if (userId) {
    const predsRes = await pool.query<PredictionRow>(
      `SELECT * FROM predictions
       WHERE match_id = $1 AND user_id = $2
       ORDER BY created_at DESC
       LIMIT 30`,
      [matchId, userId],
    );
    myPredictions = predsRes.rows.map(mapPredictionRow);
  }

  return { target, crowd, myPredictions };
}
