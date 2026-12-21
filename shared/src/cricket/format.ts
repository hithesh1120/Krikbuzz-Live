export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completed = Math.floor(safeBalls / 6);
  const remainder = safeBalls % 6;
  return `${completed}.${remainder}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs * 6) / legalBalls);
}

export function calcRequiredRunRate(
  target: number | null,
  runs: number,
  maxOvers: number,
  legalBalls: number,
): number | null {
  if (target === null) return null;
  const remainingRuns = Math.max(0, target - runs);
  if (remainingRuns === 0) return 0;
  const remainingBalls = maxOvers * 6 - legalBalls;
  if (remainingBalls <= 0) return null;
  return round2((remainingRuns * 6) / remainingBalls);
}

export function calcEconomy(runsConceded: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runsConceded * 6) / legalBalls);
}

/**
 * Standard 20-over matches limit each bowler to 4 overs.
 * Shorter exhibition formats use ceil(maxOvers / 5) so rotation always stays feasible.
 */
export function maxOversPerBowler(maxOvers: number): number {
  if (maxOvers >= 20) return 4;
  return Math.max(1, Math.ceil(maxOvers / 5));
}
