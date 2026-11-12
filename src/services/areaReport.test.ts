import { describe, expect, it } from 'vitest';

import {
  areaFeedPath,
  daysLeft,
  filterAreas,
  newSince,
  sortAreas,
  summariseNotices,
  trendOf,
  type AreaEntry,
} from './areaReport';

const NOW = Date.parse('2026-11-11T12:00:00Z');
const DAY = 86_400_000;
const at = (daysAgo: number, areaHa: number) => ({ areaHa, t: NOW - daysAgo * DAY });

function area(over: Partial<AreaEntry>): AreaEntry {
  return {
    id: 'A', name: 'Alpha', layerId: 'protected', kind: 'protected area', ha: 100, lat: 58, lon: 25, county: 'Pärnu maakond',
    ha2018: 0, share2018: 0, ha12m: 0, haPrev12m: 0, n90: 0, years: [], recent: [], ...over,
  };
}

describe('summariseNotices', () => {
  it('adds up the periods and the years, and ignores notices before 2018 or after now', () => {
    const s = summariseNotices(100, [at(10, 5), at(200, 3), at(500, 4), at(4000, 50), { areaHa: 9, t: NOW + DAY }], NOW);
    expect(s.ha2018).toBe(12);
    expect(s.share2018).toBe(0.12);
    expect(s.ha12m).toBe(8);
    expect(s.haPrev12m).toBe(4);
    expect(s.n90).toBe(1);
    expect(s.years).toHaveLength(9); // 2018 to 2026
    expect(s.years[8]).toBe(8); // 2026
    expect(s.years[7]).toBe(4); // 2025
    expect(s.years.reduce((a, b) => a + b, 0)).toBe(12);
  });

  it('never reports more than the whole area', () => {
    expect(summariseNotices(10, [at(5, 30)], NOW).share2018).toBe(1);
  });
});

describe('trendOf', () => {
  it('calls a direction only when the change is at least a quarter and at least 1 ha', () => {
    expect(trendOf({ ha12m: 20, haPrev12m: 10 })).toBe('rising');
    expect(trendOf({ ha12m: 5, haPrev12m: 10 })).toBe('falling');
    expect(trendOf({ ha12m: 10.5, haPrev12m: 10 })).toBe('steady');
    expect(trendOf({ ha12m: 0.6, haPrev12m: 0.1 })).toBe('quiet');
    expect(trendOf({ ha12m: 3, haPrev12m: 0 })).toBe('rising');
  });
});

describe('sortAreas, filterAreas', () => {
  const list = [
    area({ id: 'a', name: 'Alpha', n90: 1, share2018: 0.7, ha12m: 2, haPrev12m: 9 }),
    area({ id: 'b', name: 'Beta', n90: 9, share2018: 0.1, ha12m: 30, haPrev12m: 5, layerId: 'natura', county: 'Harju maakond' }),
    area({ id: 'c', name: 'Gamma mets', n90: 0, share2018: 0.3, ha12m: 0, haPrev12m: 0 }),
  ];

  it('sorts by recent activity, by share and by rise, without changing the input', () => {
    expect(sortAreas(list, 'active').map((a) => a.id)).toEqual(['b', 'a', 'c']);
    expect(sortAreas(list, 'share').map((a) => a.id)).toEqual(['a', 'c', 'b']);
    expect(sortAreas(list, 'rising').map((a) => a.id)).toEqual(['b', 'c', 'a']);
    expect(list.map((a) => a.id)).toEqual(['a', 'b', 'c']);
  });

  it('filters by name, kind and county', () => {
    expect(filterAreas(list, { text: ' METS ', layerId: null, county: null }).map((a) => a.id)).toEqual(['c']);
    expect(filterAreas(list, { text: '', layerId: 'natura', county: null }).map((a) => a.id)).toEqual(['b']);
    expect(filterAreas(list, { text: '', layerId: null, county: 'Pärnu maakond' }).map((a) => a.id)).toEqual(['a', 'c']);
  });
});

describe('daysLeft, newSince, areaFeedPath', () => {
  it('counts the challenge window from the approval day', () => {
    expect(daysLeft('2026-11-11', NOW)).toBe(30);
    expect(daysLeft('2026-10-12', NOW)).toBe(0);
    expect(daysLeft('2026-09-01', NOW)).toBeLessThan(0);
  });

  it('counts the notices approved after the day the reader last looked', () => {
    const a = area({ recent: [{ id: '1', approved: '2026-11-08', type: 'Thinning', areaHa: 1 }, { id: '2', approved: '2026-10-20', type: 'Thinning', areaHa: 1 }] });
    expect(newSince(a, undefined)).toBe(2);
    expect(newSince(a, '2026-11-01')).toBe(1);
    expect(newSince(a, '2026-11-08')).toBe(0);
  });

  it('builds a safe feed path from the area code', () => {
    expect(areaFeedPath('KLO1000743')).toBe('/feeds/area-KLO1000743.xml');
    expect(areaFeedPath('a/b c')).toBe('/feeds/area-a_b_c.xml');
  });
});
