import type { InningsState, MatchStateJson, PlayerRole } from '@krikbuzz/shared';

export const DEMO_MATCH_ID = 'demo';
export const DEMO_MATCH_TITLE = 'Deccan Blaze vs Marina Mariners — Simulated Demo';

export const HOME_TEAM = {
  id: 'DCB',
  name: 'Deccan Blaze',
} as const;

export const AWAY_TEAM = {
  id: 'MRM',
  name: 'Marina Mariners',
} as const;

export interface SeedPlayer {
  id: string;
  teamId: string;
  displayName: string;
  role: PlayerRole;
  battingOrder: number;
  isCaptain: boolean;
}

// 100% fictional invented squads — no real player identities.
export const DEMO_PLAYERS: readonly SeedPlayer[] = [
  // Deccan Blaze (DCB)
  { id: 'dcb_1', teamId: 'DCB', displayName: 'Aarav Kulkarni', role: 'batter', battingOrder: 1, isCaptain: true },
  { id: 'dcb_2', teamId: 'DCB', displayName: 'Rohan Deshmukh', role: 'batter', battingOrder: 2, isCaptain: false },
  { id: 'dcb_3', teamId: 'DCB', displayName: 'Kabir Nambiar', role: 'wicket_keeper', battingOrder: 3, isCaptain: false },
  { id: 'dcb_4', teamId: 'DCB', displayName: 'Devansh Reddy', role: 'batter', battingOrder: 4, isCaptain: false },
  { id: 'dcb_5', teamId: 'DCB', displayName: 'Vikramjit Gill', role: 'all_rounder', battingOrder: 5, isCaptain: false },
  { id: 'dcb_6', teamId: 'DCB', displayName: 'Sameer Joshi', role: 'all_rounder', battingOrder: 6, isCaptain: false },
  { id: 'dcb_7', teamId: 'DCB', displayName: 'Pranav Shetty', role: 'all_rounder', battingOrder: 7, isCaptain: false },
  { id: 'dcb_8', teamId: 'DCB', displayName: 'Farhan Siddiqui', role: 'bowler', battingOrder: 8, isCaptain: false },
  { id: 'dcb_9', teamId: 'DCB', displayName: 'Nikhil Rao', role: 'bowler', battingOrder: 9, isCaptain: false },
  { id: 'dcb_10', teamId: 'DCB', displayName: 'Tarun Gowda', role: 'bowler', battingOrder: 10, isCaptain: false },
  { id: 'dcb_11', teamId: 'DCB', displayName: 'Harsha Varma', role: 'bowler', battingOrder: 11, isCaptain: false },

  // Marina Mariners (MRM)
  { id: 'mrm_1', teamId: 'MRM', displayName: 'Siddharth Menon', role: 'batter', battingOrder: 1, isCaptain: false },
  { id: 'mrm_2', teamId: 'MRM', displayName: 'Karthik Subramanian', role: 'batter', battingOrder: 2, isCaptain: true },
  { id: 'mrm_3', teamId: 'MRM', displayName: 'Anirudh Balan', role: 'wicket_keeper', battingOrder: 3, isCaptain: false },
  { id: 'mrm_4', teamId: 'MRM', displayName: 'Yashwant Nair', role: 'batter', battingOrder: 4, isCaptain: false },
  { id: 'mrm_5', teamId: 'MRM', displayName: 'Tejas Pillai', role: 'all_rounder', battingOrder: 5, isCaptain: false },
  { id: 'mrm_6', teamId: 'MRM', displayName: 'Imran Qureshi', role: 'all_rounder', battingOrder: 6, isCaptain: false },
  { id: 'mrm_7', teamId: 'MRM', displayName: 'Arjun Krishnan', role: 'all_rounder', battingOrder: 7, isCaptain: false },
  { id: 'mrm_8', teamId: 'MRM', displayName: 'Gaurav Chatterjee', role: 'bowler', battingOrder: 8, isCaptain: false },
  { id: 'mrm_9', teamId: 'MRM', displayName: 'Deepak Hegde', role: 'bowler', battingOrder: 9, isCaptain: false },
  { id: 'mrm_10', teamId: 'MRM', displayName: 'Surya Prakash', role: 'bowler', battingOrder: 10, isCaptain: false },
  { id: 'mrm_11', teamId: 'MRM', displayName: 'Manav Bansal', role: 'bowler', battingOrder: 11, isCaptain: false },
];

export function createInitialInningsState(
  innings: 1 | 2,
  battingTeamId: string,
  battingTeamName: string,
  bowlingTeamId: string,
  bowlingTeamName: string,
  players: readonly SeedPlayer[],
  target: number | null,
): InningsState {
  const battingSquad = players
    .filter((p) => p.teamId === battingTeamId)
    .sort((a, b) => a.battingOrder - b.battingOrder);
  const bowlingSquad = players
    .filter((p) => p.teamId === bowlingTeamId)
    .sort((a, b) => b.battingOrder - a.battingOrder);

  const opener1 = battingSquad[0]!;
  const opener2 = battingSquad[1]!;
  const openingBowler = bowlingSquad[0]!;

  return {
    innings,
    battingTeamId,
    battingTeamName,
    bowlingTeamId,
    bowlingTeamName,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    requiredRunRate: null,
    target,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    strikerId: opener1.id,
    nonStrikerId: opener2.id,
    bowlerId: openingBowler.id,
    lastBowlerId: null,
    isFreeHit: false,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
    currentOverBalls: [],
    batters: {
      [opener1.id]: {
        playerId: opener1.id,
        name: opener1.displayName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissalText: null,
      },
      [opener2.id]: {
        playerId: opener2.id,
        name: opener2.displayName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissalText: null,
      },
    },
    bowlers: {
      [openingBowler.id]: {
        playerId: openingBowler.id,
        name: openingBowler.displayName,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      },
    },
    nextBatterIndex: 2,
    fallOfWickets: [],
    partnershipRuns: 0,
    partnershipBalls: 0,
    completed: false,
    resultText: null,
  };
}

export function createInitialMatchState(
  players: readonly SeedPlayer[] = DEMO_PLAYERS,
  batFirst: 'DCB' | 'MRM' = 'DCB',
): MatchStateJson {
  const battingTeam = batFirst === 'DCB' ? HOME_TEAM : AWAY_TEAM;
  const bowlingTeam = batFirst === 'DCB' ? AWAY_TEAM : HOME_TEAM;

  return {
    innings1: createInitialInningsState(
      1,
      battingTeam.id,
      battingTeam.name,
      bowlingTeam.id,
      bowlingTeam.name,
      players,
      null,
    ),
    innings2: null,
    tossWinnerTeamId: battingTeam.id,
    tossDecision: 'bat',
    lastResult: null,
  };
}
