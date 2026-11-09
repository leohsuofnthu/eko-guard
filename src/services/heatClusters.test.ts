import { describe, expect, it } from 'vitest';

import { heatColor, heatRadius } from './heatClusters';

describe('heatRadius', () => {
  it('grows with the count but never past 15 px, so a national load does not become one solid mass', () => {
    const r = [1, 4, 10, 40, 400, 5000].map(heatRadius);
    for (let i = 1; i < r.length; i += 1) expect(r[i]).toBeGreaterThanOrEqual(r[i - 1]);
    expect(Math.max(...r)).toBe(15);
    expect(heatRadius(6)).toBeLessThan(10); // it used to be 28 px at six notices
  });
});

describe('heatColor', () => {
  it('is red only for a cell with a notice on protected habitat or a very high weight, and one calm green otherwise', () => {
    expect(heatColor(20, 1)).toBe('#be123c');
    expect(heatColor(75, 0)).toBe('#be123c');
    // A clear-cut alone reaches 32 points: that must not light the cell up.
    expect(heatColor(32, 0)).toBe(heatColor(12, 0));
    expect(heatColor(32, 0)).not.toBe('#be123c');
  });
});
