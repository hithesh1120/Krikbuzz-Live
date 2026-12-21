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
}

const WICKET_LABELS: Record<WicketType, string> = {
  bowled: 'clean bowled',
  caught: 'caught out',
  lbw: 'trapped LBW',
  run_out: 'run out',
  stumped: 'stumped',
  hit_wicket: 'hit wicket',
};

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

  if (isWicket && wicketType) {
    const outName = dismissedPlayerName ?? strikerName;
    const label = WICKET_LABELS[wicketType];
    if (wicketType === 'run_out') {
      return `WICKET! ${outName} is run out after a sharp throw.`;
    }
    return `WICKET! ${outName} is ${label} off ${bowlerName}.`;
  }

  if (extraType === 'WD') {
    return extraRuns > 1
      ? `Wide ball from ${bowlerName}, ${extraRuns} extras added.`
      : `Wide ball from ${bowlerName}, signalled by the umpire.`;
  }

  if (extraType === 'NB') {
    if (runsOffBat > 0) {
      return `No ball from ${bowlerName}, ${strikerName} strikes ${runsOffBat}. Free hit next!`;
    }
    return `No ball from ${bowlerName}. Free hit coming up!`;
  }

  if (extraType === 'B') {
    return `${extraRuns} bye${extraRuns === 1 ? '' : 's'} taken off ${bowlerName}.`;
  }

  if (extraType === 'LB') {
    return `${extraRuns} leg-bye${extraRuns === 1 ? '' : 's'} off the pads against ${bowlerName}.`;
  }

  const fhPrefix = isFreeHit ? 'Free hit: ' : '';
  if (runsOffBat === 6) {
    return `${fhPrefix}SIX! ${strikerName} launches ${bowlerName} into the stands.`;
  }
  if (runsOffBat === 4) {
    return `${fhPrefix}FOUR! ${strikerName} drives ${bowlerName} to the boundary.`;
  }
  if (runsOffBat === 0) {
    return `${fhPrefix}Dot ball. ${bowlerName} keeps ${strikerName} quiet.`;
  }
  return `${fhPrefix}${strikerName} picks up ${runsOffBat} run${runsOffBat === 1 ? '' : 's'} off ${bowlerName}.`;
}
