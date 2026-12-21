import {
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  type PredictionBucket,
} from '../types/index.js';

export type PredictionOutcome = 'exact' | 'adjacent' | 'miss' | 'void';

export function getBucketForRuns(totalRuns: number): PredictionBucket {
  if (totalRuns <= 5) return '0-5';
  if (totalRuns <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(
  predicted: PredictionBucket,
  actualRuns: number,
): {
  actualBucket: PredictionBucket;
  points: number;
  outcome: Exclude<PredictionOutcome, 'void'>;
} {
  const actualBucket = getBucketForRuns(actualRuns);
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const distance = Math.abs(predictedIdx - actualIdx);

  if (distance === 0) {
    return { actualBucket, points: PREDICTION_POINTS.EXACT, outcome: 'exact' };
  }
  if (distance === 1) {
    return { actualBucket, points: PREDICTION_POINTS.ADJACENT, outcome: 'adjacent' };
  }
  return { actualBucket, points: PREDICTION_POINTS.MISS, outcome: 'miss' };
}
