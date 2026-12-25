export type ConnectionState = 'LIVE' | 'RECONNECTING' | 'CATCHING_UP' | 'OFFLINE';

const LAST_SEQ_PREFIX = 'krikbuzz:lastSeq:';

export function readStoredLastSeq(matchId: string): number {
  try {
    const raw = window.localStorage.getItem(`${LAST_SEQ_PREFIX}${matchId}`);
    if (!raw || !/^\d+$/.test(raw)) return 0;
    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeStoredLastSeq(matchId: string, seq: number): void {
  if (!Number.isSafeInteger(seq) || seq < 0) return;
  try {
    window.localStorage.setItem(`${LAST_SEQ_PREFIX}${matchId}`, String(seq));
  } catch {
    // Storage unavailable (private mode/quota) — continue in-memory
  }
}

export function buildWsUrl(matchId: string, since: number | null): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ matchId });
  if (since !== null && Number.isSafeInteger(since) && since >= 0) {
    params.set('since', String(since));
  }
  return `${proto}//${window.location.host}/ws?${params.toString()}`;
}

export function computeReconnectDelay(attempt: number): number {
  const base = Math.min(10_000, 500 * Math.pow(2, attempt));
  const jitter = Math.random() * 0.3 * base;
  return Math.round(base + jitter);
}
