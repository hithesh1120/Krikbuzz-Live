import { describe, expect, it } from 'vitest';
import { computeReconnectDelay } from '../src/lib/wsClient';

describe('wsClient helpers', () => {
  it('applies exponential backoff with jitter capped sensibly', () => {
    const d0 = computeReconnectDelay(0);
    const d3 = computeReconnectDelay(3);
    const d10 = computeReconnectDelay(10);

    expect(d0).toBeGreaterThanOrEqual(500);
    expect(d0).toBeLessThanOrEqual(650);
    expect(d3).toBeGreaterThanOrEqual(4000);
    expect(d3).toBeLessThanOrEqual(5200);
    expect(d10).toBeGreaterThanOrEqual(10_000);
    expect(d10).toBeLessThanOrEqual(13_000);
  });
});
