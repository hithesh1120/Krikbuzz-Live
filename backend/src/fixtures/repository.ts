import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type {
  CreateFixturePayload,
  FixtureCounts,
  FixtureMatchType,
  FixtureRecord,
  FixtureSource,
  FixtureStatus,
  UpdateFixturePayload,
} from '@krikbuzz/shared';
import { HttpError } from '../middleware/errorHandler.js';
import type { NormalizedExternalFixture } from './cricketApi.js';
import { DEFAULT_SEED_FIXTURES } from './seedData.js';

interface FixtureRow {
  id: string;
  external_id: string | null;
  source: FixtureSource;
  series_name: string;
  title: string;
  match_type: FixtureMatchType;
  status: FixtureStatus;
  home_team_id: string;
  home_team_name: string;
  away_team_id: string;
  away_team_name: string;
  venue: string;
  start_time: Date;
  home_score: string | null;
  away_score: string | null;
  result_text: string | null;
  match_id: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapFixtureRow(row: FixtureRow): FixtureRecord {
  return {
    id: row.id,
    externalId: row.external_id,
    source: row.source,
    seriesName: row.series_name,
    title: row.title,
    matchType: row.match_type,
    status: row.status,
    homeTeamId: row.home_team_id,
    homeTeamName: row.home_team_name,
    awayTeamId: row.away_team_id,
    awayTeamName: row.away_team_name,
    venue: row.venue,
    startTime: row.start_time.toISOString(),
    homeScore: row.home_score,
    awayScore: row.away_score,
    resultText: row.result_text,
    matchId: row.match_id,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function ensureDefaultFixturesSeeded(pool: Pool): Promise<'seeded' | 'exists'> {
  const existing = await pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM fixtures');
  if (Number(existing.rows[0]?.cnt ?? 0) > 0) {
    return 'exists';
  }

  const nowMs = Date.now();
  for (const item of DEFAULT_SEED_FIXTURES) {
    const startTime = new Date(nowMs + item.offsetHoursFromNow * 60 * 60 * 1000);
    await pool.query(
      `INSERT INTO fixtures (
         id, external_id, source, series_name, title, match_type, status,
         home_team_id, home_team_name, away_team_id, away_team_name,
         venue, start_time, home_score, away_score, result_text, match_id
       )
       VALUES ($1, $2, 'seed', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (id) DO NOTHING`,
      [
        item.id,
        item.externalId,
        item.seriesName,
        item.title,
        item.matchType,
        item.status,
        item.homeTeamId,
        item.homeTeamName,
        item.awayTeamId,
        item.awayTeamName,
        item.venue,
        startTime.toISOString(),
        item.homeScore,
        item.awayScore,
        item.resultText,
        item.matchId,
      ],
    );
  }

  return 'seeded';
}

export async function listFixtures(
  pool: Pool,
  statusFilter?: FixtureStatus,
): Promise<{ fixtures: FixtureRecord[]; counts: FixtureCounts; lastSyncedAt: string | null }> {
  const [rowsRes, countsRes, syncRes] = await Promise.all([
    statusFilter
      ? pool.query<FixtureRow>(
          `SELECT * FROM fixtures
           WHERE status = $1
           ORDER BY
             CASE WHEN status = 'completed' THEN -EXTRACT(EPOCH FROM start_time)
                  ELSE EXTRACT(EPOCH FROM start_time)
             END ASC`,
          [statusFilter],
        )
      : pool.query<FixtureRow>(
          `SELECT * FROM fixtures
           ORDER BY
             CASE status
               WHEN 'live' THEN 0
               WHEN 'scheduled' THEN 1
               WHEN 'upcoming' THEN 2
               ELSE 3
             END ASC,
             CASE WHEN status = 'completed' THEN -EXTRACT(EPOCH FROM start_time)
                  ELSE EXTRACT(EPOCH FROM start_time)
             END ASC`,
        ),
    pool.query<{ status: FixtureStatus; cnt: string }>(
      `SELECT status, COUNT(*)::text AS cnt FROM fixtures GROUP BY status`,
    ),
    pool.query<{ last_sync: Date | null }>(
      `SELECT MAX(updated_at) AS last_sync FROM fixtures WHERE source = 'cricapi'`,
    ),
  ]);

  const counts: FixtureCounts = { all: 0, live: 0, scheduled: 0, upcoming: 0, completed: 0 };
  for (const r of countsRes.rows) {
    const n = Number(r.cnt);
    counts[r.status] = n;
    counts.all += n;
  }

  return {
    fixtures: rowsRes.rows.map(mapFixtureRow),
    counts,
    lastSyncedAt: syncRes.rows[0]?.last_sync ? syncRes.rows[0].last_sync.toISOString() : null,
  };
}

export async function getFixtureById(pool: Pool, id: string): Promise<FixtureRecord> {
  const { rows } = await pool.query<FixtureRow>('SELECT * FROM fixtures WHERE id = $1', [id]);
  if (!rows[0]) {
    throw new HttpError(404, 'Fixture not found', 'FIXTURE_NOT_FOUND');
  }
  return mapFixtureRow(rows[0]);
}

export async function createFixture(
  pool: Pool,
  payload: CreateFixturePayload,
  createdBy: string | null,
): Promise<FixtureRecord> {
  const id = `fix-${randomUUID().slice(0, 12)}`;
  const { rows } = await pool.query<FixtureRow>(
    `INSERT INTO fixtures (
       id, external_id, source, series_name, title, match_type, status,
       home_team_id, home_team_name, away_team_id, away_team_name,
       venue, start_time, home_score, away_score, result_text, match_id, created_by
     )
     VALUES ($1, NULL, 'admin', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     RETURNING *`,
    [
      id,
      payload.seriesName,
      payload.title,
      payload.matchType,
      payload.status,
      payload.homeTeamId.toUpperCase(),
      payload.homeTeamName,
      payload.awayTeamId.toUpperCase(),
      payload.awayTeamName,
      payload.venue,
      new Date(payload.startTime).toISOString(),
      payload.homeScore ?? null,
      payload.awayScore ?? null,
      payload.resultText ?? null,
      payload.matchId ?? null,
      createdBy,
    ],
  );
  return mapFixtureRow(rows[0]!);
}

export async function updateFixture(
  pool: Pool,
  id: string,
  payload: UpdateFixturePayload,
): Promise<FixtureRecord> {
  const current = await pool.query<FixtureRow>('SELECT * FROM fixtures WHERE id = $1', [id]);
  const existing = current.rows[0];
  if (!existing) {
    throw new HttpError(404, 'Fixture not found', 'FIXTURE_NOT_FOUND');
  }

  const next = {
    seriesName: payload.seriesName ?? existing.series_name,
    title: payload.title ?? existing.title,
    matchType: payload.matchType ?? existing.match_type,
    status: payload.status ?? existing.status,
    homeTeamId: (payload.homeTeamId ?? existing.home_team_id).toUpperCase(),
    homeTeamName: payload.homeTeamName ?? existing.home_team_name,
    awayTeamId: (payload.awayTeamId ?? existing.away_team_id).toUpperCase(),
    awayTeamName: payload.awayTeamName ?? existing.away_team_name,
    venue: payload.venue ?? existing.venue,
    startTime: payload.startTime ? new Date(payload.startTime).toISOString() : existing.start_time.toISOString(),
    homeScore: payload.homeScore !== undefined ? payload.homeScore : existing.home_score,
    awayScore: payload.awayScore !== undefined ? payload.awayScore : existing.away_score,
    resultText: payload.resultText !== undefined ? payload.resultText : existing.result_text,
    matchId: payload.matchId !== undefined ? payload.matchId : existing.match_id,
  };

  const { rows } = await pool.query<FixtureRow>(
    `UPDATE fixtures
     SET series_name = $2,
         title = $3,
         match_type = $4,
         status = $5,
         home_team_id = $6,
         home_team_name = $7,
         away_team_id = $8,
         away_team_name = $9,
         venue = $10,
         start_time = $11,
         home_score = $12,
         away_score = $13,
         result_text = $14,
         match_id = $15,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      next.seriesName,
      next.title,
      next.matchType,
      next.status,
      next.homeTeamId,
      next.homeTeamName,
      next.awayTeamId,
      next.awayTeamName,
      next.venue,
      next.startTime,
      next.homeScore,
      next.awayScore,
      next.resultText,
      next.matchId,
    ],
  );
  return mapFixtureRow(rows[0]!);
}

export async function deleteFixture(pool: Pool, id: string): Promise<boolean> {
  const res = await pool.query('DELETE FROM fixtures WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function upsertExternalFixtures(
  pool: Pool,
  items: NormalizedExternalFixture[],
): Promise<{ upserted: number; lastSyncedAt: string }> {
  let upserted = 0;
  for (const item of items) {
    const rowId = item.externalId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
    await pool.query(
      `INSERT INTO fixtures (
         id, external_id, source, series_name, title, match_type, status,
         home_team_id, home_team_name, away_team_id, away_team_name,
         venue, start_time, home_score, away_score, result_text, updated_at
       )
       VALUES ($1, $2, 'cricapi', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
       ON CONFLICT (external_id) DO UPDATE SET
         series_name = EXCLUDED.series_name,
         title = EXCLUDED.title,
         match_type = EXCLUDED.match_type,
         status = EXCLUDED.status,
         home_team_id = EXCLUDED.home_team_id,
         home_team_name = EXCLUDED.home_team_name,
         away_team_id = EXCLUDED.away_team_id,
         away_team_name = EXCLUDED.away_team_name,
         venue = EXCLUDED.venue,
         start_time = EXCLUDED.start_time,
         home_score = EXCLUDED.home_score,
         away_score = EXCLUDED.away_score,
         result_text = EXCLUDED.result_text,
         updated_at = NOW()`,
      [
        rowId,
        item.externalId,
        item.seriesName,
        item.title,
        item.matchType,
        item.status,
        item.homeTeamId,
        item.homeTeamName,
        item.awayTeamId,
        item.awayTeamName,
        item.venue,
        item.startTime.toISOString(),
        item.homeScore,
        item.awayScore,
        item.resultText,
      ],
    );
    upserted += 1;
  }

  return { upserted, lastSyncedAt: new Date().toISOString() };
}
