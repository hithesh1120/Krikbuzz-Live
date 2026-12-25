-- Krikbuzz Live — Initial Schema (001_init.sql)
-- Authoritative PostgreSQL persistence model.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Matches
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  home_team_id TEXT NOT NULL,
  home_team_name TEXT NOT NULL,
  away_team_id TEXT NOT NULL,
  away_team_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('scheduled', 'live', 'completed')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  max_overs INTEGER NOT NULL CHECK (max_overs >= 1 AND max_overs <= 50),
  current_cycle INTEGER NOT NULL DEFAULT 1 CHECK (current_cycle >= 1),
  current_innings INTEGER NOT NULL DEFAULT 1 CHECK (current_innings IN (1, 2)),
  next_seq BIGINT NOT NULL DEFAULT 1 CHECK (next_seq >= 1),
  state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Players (fictional squads only)
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('batter', 'bowler', 'all_rounder', 'wicket_keeper')),
  batting_order INTEGER NOT NULL CHECK (batting_order >= 1 AND batting_order <= 15),
  is_captain BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_players_match_team ON players(match_id, team_id, batting_order);

-- 4. Balls (strictly increasing global seq across ALL innings & cycles)
CREATE TABLE IF NOT EXISTS balls (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  cycle_number INTEGER NOT NULL CHECK (cycle_number >= 1),
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  over_number INTEGER NOT NULL CHECK (over_number >= 1),
  ball_in_over INTEGER NOT NULL CHECK (ball_in_over >= 0 AND ball_in_over <= 6),
  striker_id TEXT NOT NULL REFERENCES players(id),
  non_striker_id TEXT NOT NULL REFERENCES players(id),
  bowler_id TEXT NOT NULL REFERENCES players(id),
  runs_off_bat INTEGER NOT NULL DEFAULT 0 CHECK (runs_off_bat >= 0 AND runs_off_bat <= 6),
  runs_extras INTEGER NOT NULL DEFAULT 0 CHECK (runs_extras >= 0),
  total_runs INTEGER NOT NULL CHECK (total_runs = runs_off_bat + runs_extras),
  extra_type TEXT CHECK (extra_type IN ('WD', 'NB', 'B', 'LB')),
  is_legal BOOLEAN NOT NULL,
  is_free_hit BOOLEAN NOT NULL DEFAULT FALSE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT CHECK (wicket_type IN ('bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket')),
  dismissed_player_id TEXT REFERENCES players(id),
  score_snapshot JSONB NOT NULL,
  commentary_text TEXT NOT NULL,
  commentary_source TEXT NOT NULL DEFAULT 'template' CHECK (commentary_source IN ('ai', 'template')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_balls_match_seq UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_innings_over
  ON balls(match_id, cycle_number, innings, over_number);
CREATE INDEX IF NOT EXISTS idx_balls_match_created ON balls(match_id, created_at DESC);

-- 5. Predictions (one per user/match/cycle/innings/over)
CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle_number INTEGER NOT NULL CHECK (cycle_number >= 1),
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  over_number INTEGER NOT NULL CHECK (over_number >= 1),
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  actual_runs INTEGER,
  actual_bucket TEXT CHECK (actual_bucket IN ('0-5', '6-10', '11+')),
  points_awarded INTEGER CHECK (points_awarded IN (0, 3, 10)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scored', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scored_at TIMESTAMPTZ,
  CONSTRAINT uq_predictions_user_target UNIQUE (user_id, match_id, cycle_number, innings, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_lookup
  ON predictions(match_id, cycle_number, innings, over_number, status);
CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions(user_id, match_id, created_at DESC);

-- 6. Idempotent prediction scoring ledger
CREATE TABLE IF NOT EXISTS prediction_scores (
  id BIGSERIAL PRIMARY KEY,
  prediction_id UUID NOT NULL UNIQUE REFERENCES predictions(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_number INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_number INTEGER NOT NULL,
  points INTEGER NOT NULL CHECK (points IN (0, 3, 10)),
  outcome TEXT NOT NULL CHECK (outcome IN ('exact', 'adjacent', 'miss', 'void')),
  scored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prediction_scores_leaderboard
  ON prediction_scores(match_id, user_id);

-- 7. Accepted fan chat messages only (rejected abusive content is never persisted)
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL CHECK (char_length(text) >= 1 AND char_length(text) <= 280),
  moderation_status TEXT NOT NULL DEFAULT 'accepted' CHECK (moderation_status = 'accepted'),
  moderation_source TEXT NOT NULL DEFAULT 'local' CHECK (moderation_source IN ('ai', 'local', 'fallback')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_time
  ON chat_messages(match_id, created_at DESC);

-- 8. Commentary cache keyed by structured delivery signature
CREATE TABLE IF NOT EXISTS commentary_cache (
  signature TEXT PRIMARY KEY,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Innings summaries (exactly 3 computed highlights)
CREATE TABLE IF NOT EXISTS innings_summaries (
  id BIGSERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle_number INTEGER NOT NULL CHECK (cycle_number >= 1),
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  summary_text TEXT NOT NULL,
  highlights JSONB NOT NULL,
  stats JSONB NOT NULL,
  source TEXT NOT NULL DEFAULT 'template' CHECK (source IN ('ai', 'template')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_innings_summary UNIQUE (match_id, cycle_number, innings),
  CONSTRAINT chk_three_highlights CHECK (jsonb_typeof(highlights) = 'array' AND jsonb_array_length(highlights) = 3)
);

-- 10. Transactional outbox for reliable Redis publication
CREATE TABLE IF NOT EXISTS outbox_events (
  id BIGSERIAL PRIMARY KEY,
  event_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  event_type TEXT NOT NULL,
  seq BIGINT,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbox_unpublished
  ON outbox_events(created_at ASC)
  WHERE published_at IS NULL;
