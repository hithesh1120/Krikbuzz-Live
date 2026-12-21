import type { ExtraType, InningsState, WicketType } from '../types/index.js';
import {
  calcEconomy,
  calcRequiredRunRate,
  calcRunRate,
  formatOvers,
  maxOversPerBowler,
} from './format.js';
import type { DeliveryInput, SquadPlayerRef } from './outcomes.js';
import { buildTemplateCommentary } from './templateCommentary.js';

export interface EngineContext {
  maxOvers: number;
  battingSquad: readonly SquadPlayerRef[];
  bowlingSquad: readonly SquadPlayerRef[];
}

export interface AppliedDeliveryResult {
  innings: InningsState;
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
  wasFreeHit: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayerId: string | null;
  dismissedPlayerName: string | null;
  ballNotation: string;
  commentaryText: string;
  overCompleted: boolean;
  completedOverNumber: number | null;
  completedOverRuns: number | null;
  inningsCompleted: boolean;
}

const BOWLER_CREDIT_WICKETS: ReadonlySet<WicketType> = new Set([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
]);

function cloneInnings(src: InningsState): InningsState {
  return {
    ...src,
    extras: { ...src.extras },
    currentOverBalls: [...src.currentOverBalls],
    fallOfWickets: src.fallOfWickets.map((f) => ({ ...f })),
    batters: Object.fromEntries(
      Object.entries(src.batters).map(([k, v]) => [k, { ...v }]),
    ),
    bowlers: Object.fromEntries(
      Object.entries(src.bowlers).map(([k, v]) => [k, { ...v }]),
    ),
  };
}

function getOrCreateBatter(state: InningsState, player: SquadPlayerRef) {
  const existing = state.batters[player.id];
  if (existing) return existing;
  const created = {
    playerId: player.id,
    name: player.displayName,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
    dismissalText: null,
  };
  state.batters[player.id] = created;
  return created;
}

function getOrCreateBowler(state: InningsState, player: SquadPlayerRef) {
  const existing = state.bowlers[player.id];
  if (existing) return existing;
  const created = {
    playerId: player.id,
    name: player.displayName,
    legalBalls: 0,
    overs: '0.0',
    runsConceded: 0,
    wickets: 0,
    maidens: 0,
    wides: 0,
    noBalls: 0,
    economy: 0,
  };
  state.bowlers[player.id] = created;
  return created;
}

function pickNextBowler(
  state: InningsState,
  bowlingSquad: readonly SquadPlayerRef[],
  maxOvers: number,
): string {
  const limitBalls = maxOversPerBowler(maxOvers) * 6;
  const candidates = [...bowlingSquad].sort((a, b) => b.battingOrder - a.battingOrder);

  // Prefer bowlers/all-rounders who didn't bowl last over and are under the quota
  const eligible = candidates.filter((p) => {
    if (p.id === state.bowlerId) return false;
    const stats = state.bowlers[p.id];
    const bowled = stats?.legalBalls ?? 0;
    return bowled < limitBalls;
  });

  if (eligible.length > 0) {
    // Rotate toward players with fewer overs bowled so everyone stays balanced
    eligible.sort((a, b) => {
      const aBalls = state.bowlers[a.id]?.legalBalls ?? 0;
      const bBalls = state.bowlers[b.id]?.legalBalls ?? 0;
      if (aBalls !== bBalls) return aBalls - bBalls;
      return b.battingOrder - a.battingOrder;
    });
    return eligible[0]!.id;
  }

  // Fallback: anyone other than the current bowler (prevents deadlock on tiny formats)
  const fallback = candidates.find((p) => p.id !== state.bowlerId);
  return fallback?.id ?? state.bowlerId;
}

function buildBallNotation(
  runsOffBat: number,
  extraType: ExtraType | null,
  extraRuns: number,
  isWicket: boolean,
): string {
  if (extraType === 'WD') return extraRuns > 1 ? `WD+${extraRuns - 1}` : 'WD';
  if (extraType === 'NB') return runsOffBat > 0 ? `NB+${runsOffBat}` : 'NB';
  if (isWicket) return 'W';
  if (extraType === 'B') return `${extraRuns}B`;
  if (extraType === 'LB') return `${extraRuns}LB`;
  if (runsOffBat === 0) return '0';
  return String(runsOffBat);
}

function formatDismissal(wicketType: WicketType, bowlerName: string): string {
  switch (wicketType) {
    case 'bowled':
      return `b ${bowlerName}`;
    case 'caught':
      return `c field b ${bowlerName}`;
    case 'lbw':
      return `lbw b ${bowlerName}`;
    case 'stumped':
      return `st keeper b ${bowlerName}`;
    case 'hit_wicket':
      return `hit wkt b ${bowlerName}`;
    case 'run_out':
      return 'run out';
  }
}

export function applyDelivery(
  currentInnings: InningsState,
  input: DeliveryInput,
  ctx: EngineContext,
): AppliedDeliveryResult {
  if (currentInnings.completed) {
    throw new Error('Cannot bowl a delivery in a completed innings');
  }

  const state = cloneInnings(currentInnings);
  const maxLegalBalls = ctx.maxOvers * 6;
  const overNumber = Math.floor(state.legalBalls / 6) + 1;
  const wasFreeHit = state.isFreeHit;

  const extraType: ExtraType | null = input.extraType ?? null;
  const isLegal = extraType !== 'WD' && extraType !== 'NB';

  const runsOffBat = extraType === 'WD' || extraType === 'B' || extraType === 'LB'
    ? 0
    : Math.max(0, Math.min(6, Math.floor(input.runsOffBat)));

  const rawExtraRuns = extraType
    ? Math.max(1, Math.floor(input.extraRuns ?? 1))
    : 0;

  const runsExtras = rawExtraRuns;
  const totalRuns = runsOffBat + runsExtras;

  // Enforce free-hit dismissal restriction: only run_out allowed on a free hit
  let isWicket = input.isWicket;
  let wicketType: WicketType | null = isWicket ? (input.wicketType ?? 'caught') : null;
  if (isWicket && wasFreeHit && wicketType !== 'run_out') {
    isWicket = false;
    wicketType = null;
  }
  // On a no-ball or wide, only run_out (or stumped on wide) can dismiss a batter
  if (isWicket && extraType === 'NB' && wicketType !== 'run_out') {
    isWicket = false;
    wicketType = null;
  }
  if (isWicket && extraType === 'WD' && wicketType !== 'run_out' && wicketType !== 'stumped') {
    isWicket = false;
    wicketType = null;
  }

  const battingMap = new Map(ctx.battingSquad.map((p) => [p.id, p]));
  const bowlingMap = new Map(ctx.bowlingSquad.map((p) => [p.id, p]));

  const strikerRef = battingMap.get(state.strikerId) ?? {
    id: state.strikerId,
    displayName: state.batters[state.strikerId]?.name ?? state.strikerId,
    role: 'batter' as const,
    battingOrder: 1,
  };
  const nonStrikerRef = battingMap.get(state.nonStrikerId) ?? {
    id: state.nonStrikerId,
    displayName: state.batters[state.nonStrikerId]?.name ?? state.nonStrikerId,
    role: 'batter' as const,
    battingOrder: 2,
  };
  const bowlerRef = bowlingMap.get(state.bowlerId) ?? {
    id: state.bowlerId,
    displayName: state.bowlers[state.bowlerId]?.name ?? state.bowlerId,
    role: 'bowler' as const,
    battingOrder: 11,
  };

  const striker = getOrCreateBatter(state, strikerRef);
  getOrCreateBatter(state, nonStrikerRef);
  const bowler = getOrCreateBowler(state, bowlerRef);

  // Team totals & extras breakdown
  state.runs += totalRuns;
  state.currentOverRuns += totalRuns;
  state.partnershipRuns += totalRuns;

  if (extraType === 'WD') {
    state.extras.wides += runsExtras;
    bowler.wides += runsExtras;
  } else if (extraType === 'NB') {
    state.extras.noBalls += runsExtras;
    bowler.noBalls += runsExtras;
  } else if (extraType === 'B') {
    state.extras.byes += runsExtras;
  } else if (extraType === 'LB') {
    state.extras.legByes += runsExtras;
  }
  state.extras.total =
    state.extras.wides + state.extras.noBalls + state.extras.byes + state.extras.legByes;

  // Batter stats: wides do NOT count as balls faced; byes/leg-byes count as balls faced with 0 bat runs
  if (extraType !== 'WD') {
    striker.balls += 1;
    striker.runs += runsOffBat;
    if (runsOffBat === 4) striker.fours += 1;
    if (runsOffBat === 6) striker.sixes += 1;
  }

  // Bowler runs conceded: includes bat runs + WD + NB, excludes B and LB
  const bowlerRunsThisBall =
    extraType === 'B' || extraType === 'LB' ? 0 : runsOffBat + (extraType === 'WD' || extraType === 'NB' ? runsExtras : 0);
  bowler.runsConceded += bowlerRunsThisBall;

  // Legal ball tracking
  if (isLegal) {
    state.legalBalls += 1;
    state.currentOverLegalBalls += 1;
    bowler.legalBalls += 1;
    state.partnershipBalls += 1;
  }

  const ballInOver = isLegal ? state.currentOverLegalBalls : state.currentOverLegalBalls;
  const ballNotation = buildBallNotation(runsOffBat, extraType, runsExtras, isWicket);
  state.currentOverBalls.push(ballNotation);

  // Wicket handling
  let dismissedPlayerId: string | null = null;
  let dismissedPlayerName: string | null = null;
  if (isWicket && wicketType) {
    const outSide = wicketType === 'run_out' && input.dismissedSide === 'non_striker'
      ? 'non_striker'
      : 'striker';
    dismissedPlayerId = outSide === 'striker' ? state.strikerId : state.nonStrikerId;
    const outBatter = state.batters[dismissedPlayerId];
    dismissedPlayerName = outBatter?.name ?? dismissedPlayerId;

    if (outBatter) {
      outBatter.isOut = true;
      outBatter.dismissalText = formatDismissal(wicketType, bowler.name);
    }

    if (BOWLER_CREDIT_WICKETS.has(wicketType)) {
      bowler.wickets += 1;
    }

    state.wickets += 1;
    state.fallOfWickets.push({
      wicketNumber: state.wickets,
      score: state.runs,
      overs: formatOvers(state.legalBalls),
      playerId: dismissedPlayerId,
      playerName: dismissedPlayerName,
    });
    state.partnershipRuns = 0;
    state.partnershipBalls = 0;

    // Bring next batter in if innings hasn't ended at 10 wickets
    if (state.wickets < 10) {
      const sortedBatters = [...ctx.battingSquad].sort((a, b) => a.battingOrder - b.battingOrder);
      const nextPlayer = sortedBatters[state.nextBatterIndex];
      if (nextPlayer) {
        getOrCreateBatter(state, nextPlayer);
        if (outSide === 'striker') {
          state.strikerId = nextPlayer.id;
        } else {
          state.nonStrikerId = nextPlayer.id;
        }
        state.nextBatterIndex += 1;
      }
    }
  }

  // Update free-hit state: NB sets free hit; WD/NB while on free hit preserves it; legal ball clears it
  if (extraType === 'NB') {
    state.isFreeHit = true;
  } else if (isLegal) {
    state.isFreeHit = false;
  }

  // Rotate strike on odd completed runs
  const runsForStrikeRotation =
    extraType === 'WD'
      ? Math.max(0, runsExtras - 1)
      : extraType === 'NB'
        ? runsOffBat
        : extraType === 'B' || extraType === 'LB'
          ? runsExtras
          : runsOffBat;

  if (!isWicket && runsForStrikeRotation % 2 === 1) {
    const tmp = state.strikerId;
    state.strikerId = state.nonStrikerId;
    state.nonStrikerId = tmp;
  }

  // Update derived rates and overs
  state.overs = formatOvers(state.legalBalls);
  state.runRate = calcRunRate(state.runs, state.legalBalls);
  state.requiredRunRate = calcRequiredRunRate(state.target, state.runs, ctx.maxOvers, state.legalBalls);
  bowler.overs = formatOvers(bowler.legalBalls);
  bowler.economy = calcEconomy(bowler.runsConceded, bowler.legalBalls);

  // Check innings termination (chase win, 10 wickets, or max legal balls reached)
  const chaseAchieved = state.innings === 2 && state.target !== null && state.runs >= state.target;
  const allOut = state.wickets >= 10;
  const oversExhausted = state.legalBalls >= maxLegalBalls;

  let overCompleted = false;
  let completedOverNumber: number | null = null;
  let completedOverRuns: number | null = null;

  if (state.currentOverLegalBalls === 6) {
    overCompleted = true;
    completedOverNumber = overNumber;
    completedOverRuns = state.currentOverRuns;

    if (state.currentOverRuns === 0) {
      bowler.maidens += 1;
    }

    // End of over swaps strike
    const tmp = state.strikerId;
    state.strikerId = state.nonStrikerId;
    state.nonStrikerId = tmp;

    state.lastBowlerId = state.bowlerId;
    state.currentOverLegalBalls = 0;
    state.currentOverRuns = 0;
    state.currentOverBalls = [];

    if (!chaseAchieved && !allOut && !oversExhausted) {
      const nextBowlerId = pickNextBowler(state, ctx.bowlingSquad, ctx.maxOvers);
      const nextBowlerRef = bowlingMap.get(nextBowlerId);
      if (nextBowlerRef) {
        getOrCreateBowler(state, nextBowlerRef);
      }
      state.bowlerId = nextBowlerId;
    }
  }

  const inningsCompleted = chaseAchieved || allOut || oversExhausted;
  if (inningsCompleted) {
    state.completed = true;
    if (chaseAchieved && state.target !== null) {
      state.resultText = `${state.battingTeamName} won by ${10 - state.wickets} wicket${10 - state.wickets === 1 ? '' : 's'}`;
    } else if (state.innings === 2 && state.target !== null) {
      const margin = state.target - 1 - state.runs;
      state.resultText = margin === 0
        ? 'Match tied'
        : `${state.bowlingTeamName} won by ${margin} run${margin === 1 ? '' : 's'}`;
    } else {
      state.resultText = `${state.battingTeamName} finished on ${state.runs}/${state.wickets} (${state.overs} ov)`;
    }
  }

  const commentaryText = buildTemplateCommentary({
    strikerName: strikerRef.displayName,
    bowlerName: bowlerRef.displayName,
    runsOffBat,
    extraType,
    extraRuns: runsExtras,
    isWicket,
    wicketType,
    dismissedPlayerName,
    isFreeHit: wasFreeHit,
    variationSeed: state.legalBalls + state.currentOverBalls.length,
  });

  return {
    innings: state,
    overNumber,
    ballInOver,
    strikerId: strikerRef.id,
    strikerName: strikerRef.displayName,
    nonStrikerId: nonStrikerRef.id,
    nonStrikerName: nonStrikerRef.displayName,
    bowlerId: bowlerRef.id,
    bowlerName: bowlerRef.displayName,
    runsOffBat,
    runsExtras,
    totalRuns,
    extraType,
    isLegal,
    wasFreeHit,
    isWicket,
    wicketType,
    dismissedPlayerId,
    dismissedPlayerName,
    ballNotation,
    commentaryText,
    overCompleted,
    completedOverNumber,
    completedOverRuns,
    inningsCompleted,
  };
}

export function buildDeterministicInningsSummary(innings: InningsState): {
  summaryText: string;
  highlights: [string, string, string];
  stats: Record<string, unknown>;
} {
  const batters = Object.values(innings.batters).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const bowlers = Object.values(innings.bowlers).sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
  const topBatter = batters[0];
  const topBowler = bowlers[0];

  const totalFours = batters.reduce((sum, b) => sum + b.fours, 0);
  const totalSixes = batters.reduce((sum, b) => sum + b.sixes, 0);

  const highlight1 = topBatter
    ? `Top scorer: ${topBatter.name} made ${topBatter.runs} off ${topBatter.balls} ball${topBatter.balls === 1 ? '' : 's'}.`
    : `Team scored ${innings.runs}/${innings.wickets}.`;
  const highlight2 = topBowler && topBowler.wickets > 0
    ? `Best bowling: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`
    : `Extras conceded: ${innings.extras.total} (${innings.extras.wides} WD, ${innings.extras.noBalls} NB).`;
  const highlight3 = `Boundaries hit: ${totalFours} four${totalFours === 1 ? '' : 's'} and ${totalSixes} six${totalSixes === 1 ? '' : 'es'} at ${innings.runRate.toFixed(2)} RPO.`;

  const summaryText = `${innings.battingTeamName} posted ${innings.runs}/${innings.wickets} in ${innings.overs} overs (RR ${innings.runRate.toFixed(2)}).`;

  return {
    summaryText,
    highlights: [highlight1, highlight2, highlight3],
    stats: {
      battingTeam: innings.battingTeamName,
      runs: innings.runs,
      wickets: innings.wickets,
      overs: innings.overs,
      runRate: innings.runRate,
      fours: totalFours,
      sixes: totalSixes,
      extras: innings.extras.total,
      topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
      topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runsConceded, overs: topBowler.overs } : null,
    },
  };
}
