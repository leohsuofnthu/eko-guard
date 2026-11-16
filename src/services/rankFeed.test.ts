import { describe, expect, it } from 'vitest';

import {
  NO_FILTER,
  daysLabel,
  filterFeed,
  groupByPlace,
  rankBand,
  reasonChips,
  type RankFeedItem,
} from './rankFeed';

function item(over: Partial<RankFeedItem>): RankFeedItem {
  return {
    id: 'x',
    place: 'A küla, A vald',
    county: 'Pärnu maakond',
    lat: 58,
    lon: 24,
    areaHa: 1,
    type: 'Clear-cutting',
    approved: '2026-11-03',
    daysLeft: 20,
    rank: 5,
    sensitivity: 'medium',
    reasons: [],
    nestingGap: false,
    inside: [],
    nearShore: false,
    denseArea: false,
    oldConifer: false,
    ...over,
  };
}

describe('filterFeed', () => {
  const items = [
    item({ id: 'a', county: 'Pärnu maakond', nestingGap: true, daysLeft: 3 }),
    item({ id: 'b', county: 'Harju maakond', inside: ['bird area: Kikepera linnuala'], daysLeft: 25 }),
    item({ id: 'c', county: 'Harju maakond', daysLeft: 0 }),
    item({ id: 'd', county: 'Harju maakond', daysLeft: null }),
  ];

  it('keeps everything with no filter', () => {
    expect(filterFeed(items, NO_FILTER)).toHaveLength(4);
  });

  it('filters by county, nesting gap and designated area', () => {
    expect(filterFeed(items, { ...NO_FILTER, county: 'Harju maakond' }).map((i) => i.id)).toEqual(['b', 'c', 'd']);
    expect(filterFeed(items, { ...NO_FILTER, nestingGap: true }).map((i) => i.id)).toEqual(['a']);
    expect(filterFeed(items, { ...NO_FILTER, insideArea: true }).map((i) => i.id)).toEqual(['b']);
  });

  it('"urgent" means 1 to 7 days left: not closed, not unknown', () => {
    expect(filterFeed(items, { ...NO_FILTER, urgent: true }).map((i) => i.id)).toEqual(['a']);
  });
});

describe('groupByPlace', () => {
  it('lists a place once, in rank order of its best notice, with the total area and the soonest deadline', () => {
    const g = groupByPlace([
      item({ id: '1', place: 'Kadaka', rank: 17, areaHa: 0.4, daysLeft: 24 }),
      item({ id: '2', place: 'Orajõe', rank: 16.5, areaHa: 2.6, daysLeft: 18 }),
      item({ id: '3', place: 'Kadaka', rank: 14, areaHa: 0.7, daysLeft: 5 }),
    ]);
    expect(g.map((x) => x.place)).toEqual(['Kadaka', 'Orajõe']);
    expect(g[0].items.map((i) => i.id)).toEqual(['1', '3']);
    expect(g[0].best.id).toBe('1');
    expect(g[0].areaHa).toBe(1.1);
    expect(g[0].soonest).toBe(5);
  });

  it('has no soonest deadline when none is known', () => {
    expect(groupByPlace([item({ daysLeft: null })])[0].soonest).toBeNull();
  });
});

describe('rankBand, daysLabel', () => {
  it('draws 13 and up first, 10 and up next, the rest later', () => {
    expect([14.5, 13, 12.5, 11, 10.5, 0].map(rankBand)).toEqual(['first', 'first', 'next', 'next', 'later', 'later']);
  });

  it('writes days as "24 d", "closed" or nothing', () => {
    expect(daysLabel(24)).toBe('24 d');
    expect(daysLabel(0)).toBe('closed');
    expect(daysLabel(-3)).toBe('closed');
    expect(daysLabel(null)).toBeNull();
  });
});

describe('reasonChips', () => {
  it('names the kinds of designated area once each, then the other flags, at most four', () => {
    const chips = reasonChips(
      item({
        inside: ['bird area: A', 'Natura 2000: B', 'protected area: C', 'bird area: D'],
        nestingGap: true,
        nearShore: true,
        denseArea: true,
        oldConifer: true,
      }),
    );
    expect(chips.map((c) => c.label)).toEqual(['Bird area', 'Natura 2000', 'Protected area', 'No nesting condition']);
  });

  it('has no chips when nothing stands out', () => {
    expect(reasonChips(item({}))).toEqual([]);
  });
});
