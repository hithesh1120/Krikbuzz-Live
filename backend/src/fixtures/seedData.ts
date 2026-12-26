import type { FixtureMatchType, FixtureStatus } from '@krikbuzz/shared';

export interface SeedFixture {
  id: string;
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
  offsetHoursFromNow: number;
  homeScore: string | null;
  awayScore: string | null;
  resultText: string | null;
  matchId: string | null;
}

/**
 * Sample demo schedule seeded on first boot so Completed, Scheduled, and Upcoming
 * sections work immediately even before a CRICKET_API_KEY is configured.
 * Strictly labeled with source='seed' ("Sample") — never misrepresented as live API scores.
 */
export const DEFAULT_SEED_FIXTURES: readonly SeedFixture[] = [
  // Completed (recent results)
  {
    id: 'seed-comp-1',
    externalId: 'seed:kfl-2026-m01',
    seriesName: 'Krikbuzz Franchise League 2026',
    title: 'Match 1 · Opening Clash',
    matchType: 'T20',
    status: 'completed',
    homeTeamId: 'DCB',
    homeTeamName: 'Deccan Blaze',
    awayTeamId: 'RST',
    awayTeamName: 'Royal Strikers',
    venue: 'Rajiv Gandhi Intl. Stadium, Hyderabad',
    offsetHoursFromNow: -46,
    homeScore: '184/5 (20.0 ov)',
    awayScore: '169/8 (20.0 ov)',
    resultText: 'Deccan Blaze won by 15 runs',
    matchId: null,
  },
  {
    id: 'seed-comp-2',
    externalId: 'seed:kfl-2026-m02',
    seriesName: 'Krikbuzz Franchise League 2026',
    title: 'Match 2 · Coastal Derby',
    matchType: 'T20',
    status: 'completed',
    homeTeamId: 'MRM',
    homeTeamName: 'Marina Mariners',
    awayTeamId: 'CSK',
    awayTeamName: 'Coastal Kings',
    venue: 'M. A. Chidambaram Stadium, Chennai',
    offsetHoursFromNow: -26,
    homeScore: '176/4 (19.2 ov)',
    awayScore: '172/7 (20.0 ov)',
    resultText: 'Marina Mariners won by 6 wickets',
    matchId: null,
  },
  {
    id: 'seed-comp-3',
    externalId: 'seed:kfl-2026-m03',
    seriesName: 'Krikbuzz Champions Cup',
    title: '1st ODI · Day-Night Encounter',
    matchType: 'ODI',
    status: 'completed',
    homeTeamId: 'VLT',
    homeTeamName: 'Valley Titans',
    awayTeamId: 'HLW',
    awayTeamName: 'Highland Warriors',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    offsetHoursFromNow: -14,
    homeScore: '268/9 (50.0 ov)',
    awayScore: '271/6 (48.1 ov)',
    resultText: 'Highland Warriors won by 4 wickets',
    matchId: null,
  },

  // Scheduled (confirmed near-term fixtures, next 24–48 hours)
  {
    id: 'seed-sched-1',
    externalId: 'seed:kfl-2026-m04',
    seriesName: 'Krikbuzz Franchise League 2026',
    title: 'Match 4 · Prime-Time Fixture',
    matchType: 'T20',
    status: 'scheduled',
    homeTeamId: 'DCB',
    homeTeamName: 'Deccan Blaze',
    awayTeamId: 'CSK',
    awayTeamName: 'Coastal Kings',
    venue: 'M. Chinnaswamy Stadium, Bengaluru',
    offsetHoursFromNow: 6,
    homeScore: null,
    awayScore: null,
    resultText: 'Toss 30 mins before start',
    matchId: null,
  },
  {
    id: 'seed-sched-2',
    externalId: 'seed:kfl-2026-m05',
    seriesName: 'Krikbuzz Franchise League 2026',
    title: 'Match 5 · Evening Showdown',
    matchType: 'T20',
    status: 'scheduled',
    homeTeamId: 'MRM',
    homeTeamName: 'Marina Mariners',
    awayTeamId: 'RST',
    awayTeamName: 'Royal Strikers',
    venue: 'Wankhede Stadium, Mumbai',
    offsetHoursFromNow: 28,
    homeScore: null,
    awayScore: null,
    resultText: 'Lineups announced at toss',
    matchId: null,
  },

  // Upcoming (later this week)
  {
    id: 'seed-up-1',
    externalId: 'seed:kfl-2026-m06',
    seriesName: 'Krikbuzz Franchise League 2026',
    title: 'Match 6 · Weekend Doubleheader',
    matchType: 'T20',
    status: 'upcoming',
    homeTeamId: 'RST',
    homeTeamName: 'Royal Strikers',
    awayTeamId: 'VLT',
    awayTeamName: 'Valley Titans',
    venue: 'Eden Gardens, Kolkata',
    offsetHoursFromNow: 76,
    homeScore: null,
    awayScore: null,
    resultText: null,
    matchId: null,
  },
  {
    id: 'seed-up-2',
    externalId: 'seed:kfl-2026-m07',
    seriesName: 'Krikbuzz Champions Cup',
    title: '2nd ODI · Series Decider',
    matchType: 'ODI',
    status: 'upcoming',
    homeTeamId: 'HLW',
    homeTeamName: 'Highland Warriors',
    awayTeamId: 'DCB',
    awayTeamName: 'Deccan Blaze',
    venue: 'MCA Stadium, Pune',
    offsetHoursFromNow: 124,
    homeScore: null,
    awayScore: null,
    resultText: null,
    matchId: null,
  },
  {
    id: 'seed-up-3',
    externalId: 'seed:kfl-2026-m08',
    seriesName: 'Krikbuzz Red-Ball Challenge',
    title: '4-Day Showcase Test',
    matchType: 'TEST',
    status: 'upcoming',
    homeTeamId: 'CSK',
    homeTeamName: 'Coastal Kings',
    awayTeamId: 'MRM',
    awayTeamName: 'Marina Mariners',
    venue: 'HPCA Stadium, Dharamsala',
    offsetHoursFromNow: 172,
    homeScore: null,
    awayScore: null,
    resultText: null,
    matchId: null,
  },
];
