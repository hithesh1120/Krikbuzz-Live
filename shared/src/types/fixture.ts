export type FixtureStatus = 'upcoming' | 'scheduled' | 'live' | 'completed';

export type FixtureMatchType = 'T5' | 'T10' | 'T20' | 'ODI' | 'TEST';

export type FixtureSource = 'seed' | 'admin' | 'cricapi';

export interface FixtureRecord {
  id: string;
  externalId: string | null;
  source: FixtureSource;
  seriesName: string;
  title: string;
  matchType: FixtureMatchType;
  status: FixtureStatus;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  venue: string;
  startTime: string;
  homeScore: string | null;
  awayScore: string | null;
  resultText: string | null;
  matchId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FixtureCounts {
  all: number;
  live: number;
  scheduled: number;
  upcoming: number;
  completed: number;
}

export interface FixturesListResponse {
  fixtures: FixtureRecord[];
  counts: FixtureCounts;
  realApiConfigured: boolean;
  lastSyncedAt: string | null;
}

export interface CreateFixturePayload {
  seriesName: string;
  title: string;
  matchType: FixtureMatchType;
  status: FixtureStatus;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  venue: string;
  startTime: string;
  homeScore?: string | null;
  awayScore?: string | null;
  resultText?: string | null;
  matchId?: string | null;
}

export type UpdateFixturePayload = Partial<CreateFixturePayload>;

export interface SyncFixturesResponse {
  synced: boolean;
  configured: boolean;
  provider: 'cricapi';
  upserted: number;
  skipped: number;
  message: string;
  lastSyncedAt: string | null;
}
