export type UserRole = 'fan' | 'admin';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = [
  '0-5',
  '6-10',
  '11+',
] as const;

export const PREDICTION_POINTS = {
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
} as const;

export type ExtraType = 'WD' | 'NB' | 'B' | 'LB';

export type WicketType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket';

export type CommentarySource = 'ai' | 'template';

export interface HealthResponse {
  status: 'ok';
}

export interface ApiErrorResponse {
  error: string;
  code?: string;
}

export * from './match.js';
export * from './fixture.js';
