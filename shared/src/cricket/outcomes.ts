import type { ExtraType, WicketType } from '../types/index.js';

export interface DeliveryInput {
  runsOffBat: number;
  extraType: ExtraType | null;
  extraRuns?: number;
  isWicket: boolean;
  wicketType?: WicketType | null;
  dismissedSide?: 'striker' | 'non_striker';
}

export interface SquadPlayerRef {
  id: string;
  displayName: string;
  role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
  battingOrder: number;
}

export interface WeightedDeliveryOption {
  weight: number;
  delivery: DeliveryInput;
}

export const WEIGHTED_OUTCOMES: readonly WeightedDeliveryOption[] = [
  { weight: 28, delivery: { runsOffBat: 0, extraType: null, isWicket: false } },
  { weight: 28, delivery: { runsOffBat: 1, extraType: null, isWicket: false } },
  { weight: 10, delivery: { runsOffBat: 2, extraType: null, isWicket: false } },
  { weight: 2, delivery: { runsOffBat: 3, extraType: null, isWicket: false } },
  { weight: 11, delivery: { runsOffBat: 4, extraType: null, isWicket: false } },
  { weight: 6, delivery: { runsOffBat: 6, extraType: null, isWicket: false } },
  { weight: 3, delivery: { runsOffBat: 0, extraType: 'WD', extraRuns: 1, isWicket: false } },
  { weight: 1, delivery: { runsOffBat: 0, extraType: 'WD', extraRuns: 2, isWicket: false } },
  { weight: 2, delivery: { runsOffBat: 0, extraType: 'NB', extraRuns: 1, isWicket: false } },
  { weight: 1, delivery: { runsOffBat: 4, extraType: 'NB', extraRuns: 1, isWicket: false } },
  { weight: 1, delivery: { runsOffBat: 0, extraType: 'B', extraRuns: 1, isWicket: false } },
  { weight: 1, delivery: { runsOffBat: 0, extraType: 'LB', extraRuns: 1, isWicket: false } },
  { weight: 2, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'caught' } },
  { weight: 1.5, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'bowled' } },
  { weight: 1, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'lbw' } },
  { weight: 0.7, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'run_out', dismissedSide: 'striker' } },
  { weight: 0.5, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'stumped' } },
  { weight: 0.3, delivery: { runsOffBat: 0, extraType: null, isWicket: true, wicketType: 'hit_wicket' } },
];

export function pickRandomDelivery(rng: () => number = Math.random): DeliveryInput {
  const totalWeight = WEIGHTED_OUTCOMES.reduce((sum, item) => sum + item.weight, 0);
  let target = rng() * totalWeight;
  for (const option of WEIGHTED_OUTCOMES) {
    target -= option.weight;
    if (target <= 0) {
      return { ...option.delivery };
    }
  }
  return { runsOffBat: 0, extraType: null, isWicket: false };
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
