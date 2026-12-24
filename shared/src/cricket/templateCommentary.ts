import type { ExtraType, WicketType } from '../types/index.js';

export interface TemplateCommentaryInput {
  strikerName: string;
  bowlerName: string;
  runsOffBat: number;
  extraType: ExtraType | null;
  extraRuns: number;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayerName: string | null;
  isFreeHit: boolean;
  variationSeed?: number;
}

function stableHash(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length]!;
}

/**
 * Produces concise broadcast-style delivery lines without repeating
 * bowler/striker names (callers already display "{bowlerName} to {strikerName}").
 */
export function buildTemplateCommentary(input: TemplateCommentaryInput): string {
  const {
    strikerName,
    bowlerName,
    runsOffBat,
    extraType,
    extraRuns,
    isWicket,
    wicketType,
    dismissedPlayerName,
    isFreeHit,
  } = input;

  const seed =
    (stableHash(`${strikerName}|${bowlerName}|${runsOffBat}|${extraType ?? ''}|${wicketType ?? ''}`) +
      (input.variationSeed ?? 0)) >>> 0;

  if (isWicket && wicketType) {
    const outLabel =
      dismissedPlayerName && dismissedPlayerName !== strikerName
        ? `${dismissedPlayerName} is`
        : 'OUT!';
    switch (wicketType) {
      case 'bowled':
        return `${outLabel} bowled! Straight through the gate and rattles the stumps.`;
      case 'caught':
        return `${outLabel} caught! Holes out and a clean catch is taken in the ring.`;
      case 'lbw':
        return `${outLabel} trapped LBW! Up goes the umpire's finger.`;
      case 'run_out':
        return `${outLabel} run out! Sharp work in the field breaks the stand.`;
      case 'stumped':
        return `${outLabel} stumped! Beaten in flight and caught short of the crease.`;
      case 'hit_wicket':
        return `${outLabel} hit wicket! Clips the stumps while rocking back.`;
    }
  }

  if (extraType === 'WD') {
    return extraRuns > 1
      ? `wide down the leg side, ${extraRuns} extras conceded.`
      : `wide called, too far outside the guideline.`;
  }

  if (extraType === 'NB') {
    return runsOffBat > 0
      ? `no-ball! Overstepped and still dispatched for ${runsOffBat}. Free hit next.`
      : `no-ball! Overstepped the popping crease, free hit coming up.`;
  }

  if (extraType === 'B') {
    return `${extraRuns} bye${extraRuns === 1 ? '' : 's'} stolen past the keeper.`;
  }

  if (extraType === 'LB') {
    return `${extraRuns} leg-bye${extraRuns === 1 ? '' : 's'} deflected off the pad.`;
  }

  const fhPrefix = isFreeHit ? 'free hit — ' : '';
  if (runsOffBat === 6) {
    return fhPrefix + pick([
      'SIX! Cleared the rope cleanly over long-on.',
      'SIX! Full delivery punished high into the stands.',
      'SIX! Gets right underneath it and launches it miles over.',
      'SIX! Sweet crack off the bat, sails straight over the boundary.',
    ], seed);
  }
  if (runsOffBat === 4) {
    return fhPrefix + pick([
      'FOUR! Threaded crisply past cover to the rope.',
      'FOUR! Pure timing off the middle, races across the outfield.',
      'FOUR! Finds the gap square of the wicket with ease.',
      'FOUR! Punched firmly down the ground, no chance for the fielder.',
    ], seed);
  }
  if (runsOffBat === 3) {
    return `${fhPrefix}pushed deep into the outfield, sprints back for three.`;
  }
  if (runsOffBat === 2) {
    return fhPrefix + pick([
      'worked softly into the pocket for a comfortable brace.',
      'good running between the wickets, collects two.',
      'clipped behind square on the leg side for a pair.',
    ], seed);
  }
  if (runsOffBat === 1) {
    return fhPrefix + pick([
      'nudged cleanly into the leg-side gap for a single.',
      'driven calmly to long-off to rotate the strike.',
      'tucked off the pads to square leg for one.',
      'guided with soft hands toward third man for a quick single.',
    ], seed);
  }
  return fhPrefix + pick([
    'tight length, solidly defended back down the pitch.',
    'no run, played straight back toward the bowler.',
    'good line outside off, watches it through and leaves it alone.',
    'beaten past the outside edge — pressure dot.',
  ], seed);
}
