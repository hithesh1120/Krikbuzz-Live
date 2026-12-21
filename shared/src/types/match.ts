import type { CommentarySource, ExtraType, WicketType } from './index.js';

export type MatchStatus = 'scheduled' | 'live' | 'completed';

export type PlayerRole = 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';

export interface PlayerRecord {
  id: string;
  matchId: string;
  teamId: string;
  displayName: string;
  role: PlayerRole;
  battingOrder: number;
  isCaptain: boolean;
}

export interface ExtrasBreakdown {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  total: number;
}

export interface BatterStats {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText: string | null;
}

export interface BowlerStats {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  maidens: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface InningsState {
  innings: 1 | 2;
  battingTeamId: string;
  battingTeamName: string;
  bowlingTeamId: string;
  bowlingTeamName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  extras: ExtrasBreakdown;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  lastBowlerId: string | null;
  isFreeHit: boolean;
  currentOverRuns: number;
  currentOverLegalBalls: number;
  currentOverBalls: string[];
  batters: Record<string, BatterStats>;
  bowlers: Record<string, BowlerStats>;
  nextBatterIndex: number;
  fallOfWickets: Array<{
    wicketNumber: number;
    score: number;
    overs: string;
    playerId: string;
    playerName: string;
  }>;
  partnershipRuns: number;
  partnershipBalls: number;
  completed: boolean;
  resultText: string | null;
}

export interface MatchStateJson {
  innings1: InningsState;
  innings2: InningsState | null;
  tossWinnerTeamId: string;
  tossDecision: 'bat' | 'bowl';
  lastResult: string | null;
}

export interface ScoreSnapshot {
  cycleNumber: number;
  innings: 1 | 2;
  battingTeamId: string;
  battingTeamName: string;
  bowlingTeamId: string;
  bowlingTeamName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  isFreeHit: boolean;
  extras: ExtrasBreakdown;
  strikerId: string;
  strikerName: string;
  nonStrikerId: string;
  nonStrikerName: string;
  bowlerId: string;
  bowlerName: string;
}

export interface BallRecord {
  id: string;
  matchId: string;
  seq: number;
  cycleNumber: number;
  innings: 1 | 2;
  overNumber: number;
  ballInOver: number;
  strikerId: string;
  strikerName: string;
  nonStrikerId: string;
  nonStrikerName: string;
  bowlerId: string;
  bowlerName: string;
  runsOffBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: ExtraType | null;
  isLegal: boolean;
  isFreeHit: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayerId: string | null;
  dismissedPlayerName: string | null;
  scoreSnapshot: ScoreSnapshot;
  commentaryText: string;
  commentarySource: CommentarySource;
  createdAt: string;
}

export interface PredictionTarget {
  cycleNumber: number;
  innings: 1 | 2;
  over: number;
  isOpen: boolean;
  reason: string;
}

export interface InningsSummaryRecord {
  cycleNumber: number;
  innings: 1 | 2;
  summaryText: string;
  highlights: [string, string, string];
  stats: Record<string, unknown>;
  source: CommentarySource;
  createdAt: string;
}

export interface MatchListItem {
  id: string;
  title: string;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  status: MatchStatus;
  isSimulated: boolean;
  maxOvers: number;
  currentCycle: number;
  currentInnings: 1 | 2;
  lastSeq: number;
  scoreSnapshot: ScoreSnapshot;
  updatedAt: string;
}

export interface MatchSnapshot extends MatchListItem {
  players: PlayerRecord[];
  state: MatchStateJson;
  recentBalls: BallRecord[];
  predictionTarget: PredictionTarget | null;
  inningsSummaries: InningsSummaryRecord[];
}
