import { describe, expect, it } from 'vitest';
import type { InningsState } from '../src/types/match.js';
import {
  applyDelivery,
  buildDeterministicInningsSummary,
  calcRequiredRunRate,
  calcRunRate,
  formatOvers,
  maxOversPerBowler,
  type SquadPlayerRef,
} from '../src/cricket/index.js';

const BATTING_SQUAD: SquadPlayerRef[] = Array.from({ length: 11 }, (_, i) => ({
  id: `bat_${i + 1}`,
  displayName: `Batter ${i + 1}`,
  role: 'batter',
  battingOrder: i + 1,
}));

const BOWLING_SQUAD: SquadPlayerRef[] = Array.from({ length: 11 }, (_, i) => ({
  id: `bowl_${i + 1}`,
  displayName: `Bowler ${i + 1}`,
  role: i >= 6 ? 'bowler' : 'all_rounder',
  battingOrder: i + 1,
}));

function makeInnings(overrides: Partial<InningsState> = {}): InningsState {
  return {
    innings: 1,
    battingTeamId: 'DCB',
    battingTeamName: 'Deccan Blaze',
    bowlingTeamId: 'MRM',
    bowlingTeamName: 'Marina Mariners',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    requiredRunRate: null,
    target: null,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    strikerId: 'bat_1',
    nonStrikerId: 'bat_2',
    bowlerId: 'bowl_11',
    lastBowlerId: null,
    isFreeHit: false,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
    currentOverBalls: [],
    batters: {
      bat_1: { playerId: 'bat_1', name: 'Batter 1', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissalText: null },
      bat_2: { playerId: 'bat_2', name: 'Batter 2', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissalText: null },
    },
    bowlers: {
      bowl_11: { playerId: 'bowl_11', name: 'Bowler 11', legalBalls: 0, overs: '0.0', runsConceded: 0, wickets: 0, maidens: 0, wides: 0, noBalls: 0, economy: 0 },
    },
    nextBatterIndex: 2,
    fallOfWickets: [],
    partnershipRuns: 0,
    partnershipBalls: 0,
    completed: false,
    resultText: null,
    ...overrides,
  };
}

const ctx5 = { maxOvers: 5, battingSquad: BATTING_SQUAD, bowlingSquad: BOWLING_SQUAD };

describe('shared cricket engine', () => {
  it('formats overs from legal balls only and never produces x.6', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(17)).toBe('2.5');
    expect(formatOvers(18)).toBe('3.0');
  });

  it('calculates run rate and required run rate accurately', () => {
    expect(calcRunRate(0, 0)).toBe(0);
    expect(calcRunRate(12, 6)).toBe(12);
    expect(calcRunRate(25, 12)).toBe(12.5);
    expect(calcRequiredRunRate(51, 31, 5, 12)).toBe(6.67);
    expect(calcRequiredRunRate(null, 10, 5, 6)).toBeNull();
    expect(maxOversPerBowler(20)).toBe(4);
    expect(maxOversPerBowler(5)).toBe(1);
  });

  it('handles wides as illegal balls with bowler & team runs, not batter balls faced', () => {
    const res = applyDelivery(makeInnings(), { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false }, ctx5);
    expect(res.isLegal).toBe(false);
    expect(res.innings.legalBalls).toBe(0);
    expect(res.innings.runs).toBe(1);
    expect(res.innings.extras.wides).toBe(1);
    expect(res.innings.batters.bat_1?.balls).toBe(0);
    expect(res.innings.bowlers.bowl_11?.runsConceded).toBe(1);
    expect(res.innings.bowlers.bowl_11?.wides).toBe(1);
    expect(res.ballNotation).toBe('WD');
  });

  it('handles no-balls with bat runs and sets free hit', () => {
    const res = applyDelivery(makeInnings(), { runsOffBat: 4, extraType: 'NB', extraRuns: 1, isWicket: false }, ctx5);
    expect(res.isLegal).toBe(false);
    expect(res.innings.runs).toBe(5);
    expect(res.innings.batters.bat_1?.runs).toBe(4);
    expect(res.innings.batters.bat_1?.fours).toBe(1);
    expect(res.innings.batters.bat_1?.balls).toBe(1);
    expect(res.innings.bowlers.bowl_11?.runsConceded).toBe(5);
    expect(res.innings.isFreeHit).toBe(true);

    // Free hit blocks bowled/caught wickets
    const blocked = applyDelivery(res.innings, { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'bowled' }, ctx5);
    expect(blocked.isWicket).toBe(false);
    expect(blocked.innings.wickets).toBe(0);
    expect(blocked.innings.isFreeHit).toBe(false);

    // Free hit preserves itself if followed by a wide
    const fhWide = applyDelivery(res.innings, { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false }, ctx5);
    expect(fhWide.innings.isFreeHit).toBe(true);

    // Free hit still allows run out
    const fhRunOut = applyDelivery(res.innings, { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'run_out' }, ctx5);
    expect(fhRunOut.isWicket).toBe(true);
    expect(fhRunOut.innings.wickets).toBe(1);
    expect(fhRunOut.innings.bowlers.bowl_11?.wickets).toBe(0);
  });

  it('counts byes and leg-byes as legal balls without charging batter or bowler', () => {
    const bye = applyDelivery(makeInnings(), { runsOffBat: 0, extraType: 'B', extraRuns: 2, isWicket: false }, ctx5);
    expect(bye.isLegal).toBe(true);
    expect(bye.innings.runs).toBe(2);
    expect(bye.innings.extras.byes).toBe(2);
    expect(bye.innings.batters.bat_1?.runs).toBe(0);
    expect(bye.innings.batters.bat_1?.balls).toBe(1);
    expect(bye.innings.bowlers.bowl_11?.runsConceded).toBe(0);

    const lb = applyDelivery(bye.innings, { runsOffBat: 0, extraType: 'LB', extraRuns: 1, isWicket: false }, ctx5);
    expect(lb.innings.extras.legByes).toBe(1);
    expect(lb.innings.runs).toBe(3);
    expect(lb.innings.bowlers.bowl_11?.runsConceded).toBe(0);
    // Odd leg-bye rotates strike
    expect(lb.innings.strikerId).toBe('bat_2');
  });

  it('completes an over only after 6 legal balls, swaps strike, and changes bowler', () => {
    let state = makeInnings();
    // Bowl 2 wides + 6 dots = 8 events, 1 completed over
    state = applyDelivery(state, { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false }, ctx5).innings;
    state = applyDelivery(state, { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false }, ctx5).innings;
    for (let i = 0; i < 5; i++) {
      const r = applyDelivery(state, { runsOffBat: 0, extraType: null, isWicket: false }, ctx5);
      expect(r.overCompleted).toBe(false);
      state = r.innings;
    }
    const last = applyDelivery(state, { runsOffBat: 1, extraType: null, isWicket: false }, ctx5);
    expect(last.overCompleted).toBe(true);
    expect(last.completedOverRuns).toBe(3);
    expect(last.innings.overs).toBe('1.0');
    // Single off last ball + end-of-over swap cancels out → bat_1 stays on strike
    expect(last.innings.strikerId).toBe('bat_1');
    expect(last.innings.bowlerId).not.toBe('bowl_11');
  });

  it('ends innings on successful chase in innings 2', () => {
    const chasing = makeInnings({ innings: 2, target: 10, runs: 6 });
    const res = applyDelivery(chasing, { runsOffBat: 4, extraType: null, isWicket: false }, ctx5);
    expect(res.inningsCompleted).toBe(true);
    expect(res.innings.completed).toBe(true);
    expect(res.innings.resultText).toMatch(/won by 10 wickets/);
  });

  it('ends innings on 10th wicket', () => {
    const inn = makeInnings({ wickets: 9 });
    const res = applyDelivery(inn, { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'caught' }, ctx5);
    expect(res.inningsCompleted).toBe(true);
    expect(res.innings.wickets).toBe(10);
  });

  it('produces deterministic summary with exactly 3 highlights', () => {
    let state = makeInnings();
    state = applyDelivery(state, { runsOffBat: 6, extraType: null, isWicket: false }, ctx5).innings;
    state = applyDelivery(state, { runsOffBat: 4, extraType: null, isWicket: false }, ctx5).innings;
    const summary = buildDeterministicInningsSummary(state);
    expect(summary.highlights).toHaveLength(3);
    expect(summary.summaryText).toContain('10/0');
  });
});
