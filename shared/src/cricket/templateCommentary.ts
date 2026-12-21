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
    const outName = dismissedPlayerName ?? strikerName;
    switch (wicketType) {
      case 'bowled':
        return `${outName} is bowled by ${bowlerName}. Straight through the gate.`;
      case 'caught':
        return `${outName} holes out off ${bowlerName}. Clean catch in the ring.`;
      case 'lbw':
        return `${outName} trapped LBW by ${bowlerName}. Up goes the umpire's finger.`;
      case 'run_out':
        return `${outName} is run out. Direct work in the field breaks the stand.`;
      case 'stumped':
        return `${outName} stumped off ${bowlerName}. Beaten in flight and out of the crease.`;
      case 'hit_wicket':
        return `${outName} hit wicket off ${bowlerName}. Clips the stumps while going back.`;
    }
  }

  if (extraType === 'WD') {
    return extraRuns > 1
      ? `Wide down the leg side from ${bowlerName}, ${extraRuns} extras conceded.`
      : `Wide called against ${bowlerName}, too far outside the guideline.`;
  }

  if (extraType === 'NB') {
    return runsOffBat > 0
      ? `No-ball from ${bowlerName}, and ${strikerName} still puts it away for ${runsOffBat}. Free hit next.`
      : `No-ball from ${bowlerName}. Overstepped, free hit coming up.`;
  }

  if (extraType === 'B') {
    return `${extraRuns} bye${extraRuns === 1 ? '' : 's'} stolen past the keeper off ${bowlerName}.`;
  }

  if (extraType === 'LB') {
    return `${extraRuns} leg-bye${extraRuns === 1 ? '' : 's'} off the pad against ${bowlerName}.`;
  }

  const fhPrefix = isFreeHit ? 'Free hit: ' : '';
  if (runsOffBat === 6) {
    return fhPrefix + pick([
      `Six! ${strikerName} clears the rope cleanly off ${bowlerName}.`,
      `Six! Full and punished by ${strikerName} over long-on.`,
      `Six! ${strikerName} gets right underneath ${bowlerName} and sends it over.`,
    ], seed);
  }
  if (runsOffBat === 4) {
    return fhPrefix + pick([
      `Four. ${strikerName} threads ${bowlerName} past cover to the rope.`,
      `Four. Crisp timing from ${strikerName}, no chance for the outfield.`,
      `Four. ${strikerName} finds the gap square off ${bowlerName}.`,
    ], seed);
  }
  if (runsOffBat === 3) {
    return `${fhPrefix}${strikerName} pushes into the deep and comes back for three off ${bowlerName}.`;
  }
  if (runsOffBat === 2) {
    return fhPrefix + pick([
      `${strikerName} works ${bowlerName} into the pocket for a brace.`,
      `Good running — ${strikerName} collects two off ${bowlerName}.`,
    ], seed);
  }
  if (runsOffBat === 1) {
    return fhPrefix + pick([
      `${strikerName} nudges ${bowlerName} into the gap and rotates strike.`,
      `Single taken. ${strikerName} keeps the scoreboard ticking off ${bowlerName}.`,
      `Tucked into the leg side for one by ${strikerName}.`,
    ], seed);
  }
  return fhPrefix + pick([
    `Dot ball. ${bowlerName} hits a tight length; defended by ${strikerName}.`,
    `No run. Played straight back to ${bowlerName}.`,
    `Good line from ${bowlerName}, ${strikerName} leaves it alone.`,
    `Beaten outside off by ${bowlerName}. Pressure dot.`,
  ], seed);
}
