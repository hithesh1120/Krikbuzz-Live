import type {
  BallRecord,
  CreateFixturePayload,
  FixtureRecord,
  FixturesListResponse,
  FixtureStatus,
  MatchListItem,
  MatchSnapshot,
  PredictionBucket,
  PredictionTarget,
  PublicUser,
  SyncFixturesResponse,
  UpdateFixturePayload,
} from '@krikbuzz/shared';

const TOKEN_STORAGE_KEY = 'krikbuzz:authToken';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    let retryAfterSeconds: number | undefined;
    const retryHeader = res.headers.get('retry-after');
    if (retryHeader && /^\d+$/.test(retryHeader)) {
      retryAfterSeconds = Number(retryHeader);
    }
    try {
      const errBody = (await res.json()) as {
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
      };
      if (errBody.error) message = errBody.error;
      if (errBody.code) code = errBody.code;
      if (typeof errBody.retryAfterSeconds === 'number') {
        retryAfterSeconds = errBody.retryAfterSeconds;
      }
    } catch {
      // keep fallback message
    }
    throw new ApiError(res.status, message, code, retryAfterSeconds);
  }

  return (await res.json()) as T;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface PredictionItem {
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

export interface PredictionStateResponse {
  target: PredictionTarget | null;
  crowd: {
    innings: 1 | 2;
    over: number;
    total: number;
    counts: Record<PredictionBucket, number>;
  } | null;
  myPredictions: PredictionItem[];
}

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

export interface ChatMessageItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationSource: 'ai' | 'local' | 'fallback';
  createdAt: string;
}

export interface AskResponse {
  answer: string;
  grounded_seq: number;
  intent: string;
  source: 'ai-classified' | 'rule-classified';
}

export const api = {
  listMatches: () => apiRequest<{ matches: MatchListItem[] }>('/api/matches'),
  getMatch: (id: string) => apiRequest<MatchSnapshot>(`/api/matches/${encodeURIComponent(id)}`),
  getBallsSince: (id: string, since: number) =>
    apiRequest<{ balls: BallRecord[] }>(`/api/matches/${encodeURIComponent(id)}/balls?since=${since}`),
  signup: (payload: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => apiRequest<{ user: PublicUser }>('/api/auth/me'),
  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getPredictionState: (matchId: string) =>
    apiRequest<PredictionStateResponse>(`/api/matches/${encodeURIComponent(matchId)}/predictions/state`),
  submitPrediction: (matchId: string, payload: { innings: 1 | 2; over: number; bucket: PredictionBucket }) =>
    apiRequest<{ prediction: PredictionItem }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLeaderboard: (matchId: string) =>
    apiRequest<LeaderboardResponse>(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getChat: (matchId: string, limit = 50) =>
    apiRequest<{ messages: ChatMessageItem[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`),
  postChat: (matchId: string, text: string) =>
    apiRequest<{ message: ChatMessageItem }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  deleteChatMessage: (matchId: string, messageId: string) =>
    apiRequest<{ deleted: boolean; messageId: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' },
    ),
  clearChat: (matchId: string) =>
    apiRequest<{ cleared: boolean; deletedCount: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      { method: 'DELETE' },
    ),
  ask: (matchId: string, question: string) =>
    apiRequest<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  simulate: (matchId: string, body?: Record<string, unknown>) =>
    apiRequest<{ type: 'ball'; seq: number; ball: BallRecord }>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: body ? JSON.stringify(body) : JSON.stringify({}),
    }),
  getSimulatorStatus: (matchId: string) =>
    apiRequest<{ paused: boolean; isLeader: boolean; enabled: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulator/status`,
    ),
  pauseSimulator: (matchId: string) =>
    apiRequest<{ paused: boolean; enabled: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulator/pause`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  resumeSimulator: (matchId: string) =>
    apiRequest<{ paused: boolean; enabled: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulator/resume`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  getPushStatus: () =>
    apiRequest<{ vapidConfigured: boolean; vapidPublicKey: string | null; subscriberCount: number }>(
      '/api/push/status',
    ),
  subscribePush: (payload: {
    endpoint: string;
    keys?: { p256dh?: string; auth?: string };
    matchId?: string;
    events?: Array<'wicket' | 'six' | 'innings_end'>;
  }) =>
    apiRequest<{ subscribed: boolean; vapidConfigured: boolean; deliveryMode: string }>(
      '/api/push/subscribe',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  unsubscribePush: (endpoint: string) =>
    apiRequest<{ subscribed: boolean; removed: boolean }>('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
  listFixtures: (status?: FixtureStatus | 'all') => {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<FixturesListResponse>(`/api/fixtures${qs}`);
  },
  createFixture: (payload: CreateFixturePayload) =>
    apiRequest<{ fixture: FixtureRecord }>('/api/fixtures', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFixture: (id: string, payload: UpdateFixturePayload) =>
    apiRequest<{ fixture: FixtureRecord }>(`/api/fixtures/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteFixture: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/fixtures/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  syncFixtures: () =>
    apiRequest<SyncFixturesResponse>('/api/fixtures/sync', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
