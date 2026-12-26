-- Krikbuzz Live — Fixtures / Schedule Hub (002_fixtures.sql)
-- Persists completed, scheduled, upcoming, and live matches (seed, admin-managed, or synced from CricketData.org).

CREATE TABLE IF NOT EXISTS fixtures (
  id TEXT PRIMARY KEY,
  external_id TEXT UNIQUE,
  source TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('seed', 'admin', 'cricapi')),
  series_name TEXT NOT NULL,
  title TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'T20' CHECK (match_type IN ('T5', 'T10', 'T20', 'ODI', 'TEST')),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'scheduled', 'live', 'completed')),
  home_team_id TEXT NOT NULL,
  home_team_name TEXT NOT NULL,
  away_team_id TEXT NOT NULL,
  away_team_name TEXT NOT NULL,
  venue TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  home_score TEXT,
  away_score TEXT,
  result_text TEXT,
  match_id TEXT REFERENCES matches(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fixtures_status_time
  ON fixtures(status, start_time ASC);
CREATE INDEX IF NOT EXISTS idx_fixtures_start_time
  ON fixtures(start_time DESC);
