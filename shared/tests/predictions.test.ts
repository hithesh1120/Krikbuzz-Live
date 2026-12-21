import { describe, expect, it } from 'vitest';
import { getBucketForRuns, scorePredictionBucket } from '../src/cricket/predictions.js';

describe('prediction buckets and scoring rules', () => {
  it('maps runs into exact buckets', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(24)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, and 0 for non-adjacent', () => {
    expect(scorePredictionBucket('6-10', 8)).toEqual({
      actualBucket: '6-10',
      points: 10,
      outcome: 'exact',
    });
    expect(scorePredictionBucket('0-5', 7)).toEqual({
      actualBucket: '6-10',
      points: 3,
      outcome: 'adjacent',
    });
    expect(scorePredictionBucket('11+', 9)).toEqual({
      actualBucket: '6-10',
      points: 3,
      outcome: 'adjacent',
    });
    expect(scorePredictionBucket('0-5', 14)).toEqual({
      actualBucket: '11+',
      points: 0,
      outcome: 'miss',
    });
    expect(scorePredictionBucket('11+', 3)).toEqual({
      actualBucket: '0-5',
      points: 0,
      outcome: 'miss',
    });
  });
});
