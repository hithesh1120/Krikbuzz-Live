import type { FixtureMatchType, FixtureStatus } from '@krikbuzz/shared';

interface CricApiTeamInfo {
  name?: string;
  shortname?: string;
  img?: string;
}

interface CricApiScore {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

interface CricApiMatch {
  id?: string;
  name?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  date?: string;
  dateTimeGMT?: string;
  teams?: string[];
  teamInfo?: CricApiTeamInfo[];
  score?: CricApiScore[];
  matchStarted?: boolean;
  matchEnded?: boolean;
}

interface CricApiResponse {
  status?: string;
  reason?: string;
  data?: CricApiMatch[];
}

export interface NormalizedExternalFixture {
  externalId: string;
  seriesName: string;
  title: string;
  matchType: FixtureMatchType;
  status: FixtureStatus;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  venue: string;
  startTime: Date;
  homeScore: string | null;
  awayScore: string | null;
  resultText: string | null;
}

function mapMatchType(raw?: string): FixtureMatchType {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === 'test') return 'TEST';
  if (value === 'odi') return 'ODI';
  if (value === 't10') return 'T10';
  if (value === 't5') return 'T5';
  return 'T20';
}

function deriveShortCode(name: string, shortname?: string): string {
  const cleanShort = shortname?.trim().toUpperCase();
  if (cleanShort && cleanShort.length >= 2 && cleanShort.length <= 5) {
    return cleanShort;
  }
  const words = name.replace(/[^a-zA-Z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.slice(0, 3).map((w) => w[0]!.toUpperCase()).join('');
  }
  return (words[0] ?? 'TBD').slice(0, 3).toUpperCase();
}

function formatScore(entry: CricApiScore): string {
  const r = typeof entry.r === 'number' ? entry.r : 0;
  const w = typeof entry.w === 'number' ? entry.w : 0;
  const o = typeof entry.o === 'number' ? entry.o : 0;
  return `${r}/${w} (${o} ov)`;
}

function assignScores(
  scores: CricApiScore[] | undefined,
  homeName: string,
  awayName: string,
): { homeScore: string | null; awayScore: string | null } {
  if (!scores || scores.length === 0) return { homeScore: null, awayScore: null };
  const homeLower = homeName.toLowerCase();
  const awayLower = awayName.toLowerCase();
  const homeParts: string[] = [];
  const awayParts: string[] = [];

  for (const s of scores) {
    const label = (s.inning ?? '').toLowerCase();
    const formatted = formatScore(s);
    if (label.includes(homeLower)) homeParts.push(formatted);
    else if (label.includes(awayLower)) awayParts.push(formatted);
    else if (homeParts.length === 0) homeParts.push(formatted);
    else awayParts.push(formatted);
  }

  return {
    homeScore: homeParts.length > 0 ? homeParts.join(' & ') : null,
    awayScore: awayParts.length > 0 ? awayParts.join(' & ') : null,
  };
}

function parseStartTime(raw: CricApiMatch): Date {
  const candidate = raw.dateTimeGMT
    ? (raw.dateTimeGMT.endsWith('Z') ? raw.dateTimeGMT : `${raw.dateTimeGMT}Z`)
    : raw.date
      ? `${raw.date}T14:00:00Z`
      : null;
  if (candidate) {
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function deriveStatus(raw: CricApiMatch, startTime: Date): FixtureStatus {
  if (raw.matchEnded) return 'completed';
  if (raw.matchStarted) return 'live';
  const hoursAhead = (startTime.getTime() - Date.now()) / (1000 * 60 * 60);
  if (hoursAhead <= 48 && hoursAhead >= -6) return 'scheduled';
  return 'upcoming';
}

function splitTitleAndSeries(name: string): { title: string; seriesName: string } {
  const parts = name.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return {
      title: parts.slice(1).join(', '),
      seriesName: parts[0]!,
    };
  }
  return { title: name || 'Cricket Match', seriesName: 'International & League' };
}

function normalizeMatch(raw: CricApiMatch): NormalizedExternalFixture | null {
  if (!raw.id) return null;
  const homeName = raw.teams?.[0]?.trim() || raw.teamInfo?.[0]?.name?.trim();
  const awayName = raw.teams?.[1]?.trim() || raw.teamInfo?.[1]?.name?.trim();
  if (!homeName || !awayName) return null;

  const homeInfo = raw.teamInfo?.find((t) => t.name?.toLowerCase() === homeName.toLowerCase()) ?? raw.teamInfo?.[0];
  const awayInfo = raw.teamInfo?.find((t) => t.name?.toLowerCase() === awayName.toLowerCase()) ?? raw.teamInfo?.[1];

  const startTime = parseStartTime(raw);
  const status = deriveStatus(raw, startTime);
  const { homeScore, awayScore } = assignScores(raw.score, homeName, awayName);
  const { title, seriesName } = splitTitleAndSeries(raw.name ?? `${homeName} vs ${awayName}`);

  return {
    externalId: `cricapi:${raw.id}`,
    seriesName: seriesName.slice(0, 120),
    title: title.slice(0, 140),
    matchType: mapMatchType(raw.matchType),
    status,
    homeTeamId: deriveShortCode(homeName, homeInfo?.shortname),
    homeTeamName: homeName.slice(0, 80),
    awayTeamId: deriveShortCode(awayName, awayInfo?.shortname),
    awayTeamName: awayName.slice(0, 80),
    venue: (raw.venue?.trim() || 'TBD').slice(0, 140),
    startTime,
    homeScore,
    awayScore,
    resultText: raw.status?.trim() ? raw.status.trim().slice(0, 200) : null,
  };
}

async function fetchEndpoint(url: string, timeoutMs: number): Promise<CricApiMatch[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Cricket API returned HTTP ${res.status}`);
    }
    const body = (await res.json()) as CricApiResponse;
    if (body.status && body.status.toLowerCase() !== 'success') {
      throw new Error(body.reason || 'Cricket API rejected request');
    }
    return Array.isArray(body.data) ? body.data : [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRealCricketFixtures(
  apiKey: string,
  baseUrl: string = 'https://api.cricapi.com/v1',
  timeoutMs: number = 8000,
): Promise<NormalizedExternalFixture[]> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const encodedKey = encodeURIComponent(apiKey);

  const [current, upcoming] = await Promise.all([
    fetchEndpoint(`${cleanBase}/currentMatches?apikey=${encodedKey}&offset=0`, timeoutMs),
    fetchEndpoint(`${cleanBase}/matches?apikey=${encodedKey}&offset=0`, timeoutMs),
  ]);

  const byId = new Map<string, NormalizedExternalFixture>();
  for (const raw of [...current, ...upcoming]) {
    const normalized = normalizeMatch(raw);
    if (normalized) {
      byId.set(normalized.externalId, normalized);
    }
  }

  return [...byId.values()].slice(0, 40);
}
