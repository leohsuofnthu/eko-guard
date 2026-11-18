import { describe, expect, it } from 'vitest';

import { DEFAULT_IMPACT_SETTINGS, NESTING_RED_MIN_SHARE, NESTING_SLIVER_SHARE } from '../config/accumulatedImpact';
import type { PermitFeature } from '../types';
import { assessImpact, computeAccumulatedImpact, nestingSeasonFor } from './accumulatedImpact';
import type { ContextReading, NestingCondition, NestingReading } from './contextLayers';

const focus = {
  type: 'Feature',
  properties: { id: 'T1', type: 'LR', area: '3 ha', approvedAt: '2026-02-01', approvedAtMs: Date.parse('2026-02-01'), validUntil: '2028-01-31', validUntilMs: Date.parse('2028-01-31') },
  geometry: { type: 'Polygon', coordinates: [[[24.8, 58.1], [24.801, 58.1], [24.801, 58.101], [24.8, 58.101], [24.8, 58.1]]] },
} as unknown as PermitFeature;

function ctx(nesting: Partial<NestingReading> | null, condition: NestingCondition | null = null): ContextReading {
  return {
    nesting: nesting && { redShare: 0, yellowShare: 0, protectedShare: 0, staleShare: 0, ...nesting },
    roads: null,
    water: null,
    failed: [],
    truncated: [],
    decision: { loaded: true, condition },
  } as ContextReading;
}

function assess(context: ContextReading | null) {
  const impact = computeAccumulatedImpact(focus, [], DEFAULT_IMPACT_SETTINGS);
  return assessImpact(focus, impact, DEFAULT_IMPACT_SETTINGS, { failed: [], truncated: [] }, context, null);
}
const mentionsRed = (a: ReturnType<typeof assess>) => a.sensitivityReasons.some((r) => /red nesting/i.test(r));

describe('nesting-peace rule', () => {
  it('has the thresholds the README documents', () => {
    expect(NESTING_RED_MIN_SHARE).toBe(0.1);
    expect(NESTING_SLIVER_SHARE).toBe(0.02);
  });

  it('gives nothing without context', () => {
    expect(mentionsRed(assess(null))).toBe(false);
  });

  it('raises a permit with red stands outside protected areas to Medium, not High', () => {
    const a = assess(ctx({ redShare: 0.5 }));
    expect(a.sensitivity).toBe('medium');
    expect(mentionsRed(a)).toBe(true);
  });

  it('adds nothing for red inside a protected area (the area rule already speaks)', () => {
    const a = assess(ctx({ redShare: 0.5, protectedShare: 0.5 }));
    expect(mentionsRed(a)).toBe(false);
    expect(a.sensitivity).toBe('none');
  });

  it('ignores red below the 10% threshold', () => {
    const a = assess(ctx({ redShare: 0.05 }));
    expect(mentionsRed(a)).toBe(false);
    expect(a.sensitivity).toBe('none');
  });

  it('ignores slivers under 2%', () => {
    const a = assess(ctx({ redShare: 0.01 }));
    expect(a.facts.every((f) => !/red/i.test(f.text))).toBe(true);
  });

  it('treats yellow as a fact only, never a tier change', () => {
    const a = assess(ctx({ yellowShare: 0.9 }));
    expect(a.sensitivity).toBe('none');
    expect(a.facts.some((f) => /yellow/i.test(f.text))).toBe(true);
  });

  it('warns when stands were inventoried after approval', () => {
    const a = assess(ctx({ staleShare: 0.5 }));
    expect(a.gaps.some((g) => /inventoried after the notice/i.test(g))).toBe(true);
  });

  it('says in the facts when the decision text sets no nesting condition for a red permit', () => {
    const a = assess(ctx({ redShare: 0.5 }, null));
    expect(a.facts.some((f) => /sets no nesting condition/i.test(f.text))).toBe(true);
  });

  it('shows a specific nesting condition from the decision text', () => {
    const a = assess(ctx({ redShare: 0.5 }, { kind: 'specific', text: 'Raiet ei tohi teha pesitsusajal.' }));
    expect(a.facts.some((f) => /Decision text sets a nesting condition/i.test(f.text))).toBe(true);
  });
});

describe('nestingSeasonFor', () => {
  const ms = (d: string) => new Date(d).getTime();
  it('lists each nesting season a two-year notice covers', () => {
    const r = nestingSeasonFor({ approvedAtMs: ms('2026-06-17'), validUntilMs: ms('2028-06-16') });
    expect(r.applies).toBe(true);
    expect(r.years).toEqual([2026, 2027, 2028]);
    expect(r.assumed).toBe(false);
  });
  it('skips a season that is over before approval', () => {
    expect(nestingSeasonFor({ approvedAtMs: ms('2026-08-01'), validUntilMs: ms('2028-03-01') }).years).toEqual([2027]);
  });
  it('says no for a notice that misses every season', () => {
    const r = nestingSeasonFor({ approvedAtMs: ms('2026-08-01'), validUntilMs: ms('2027-03-01') });
    expect(r.applies).toBe(false);
    expect(r.years).toEqual([]);
  });
  it('assumes two years when the end date is missing', () => {
    const r = nestingSeasonFor({ approvedAtMs: ms('2020-11-03') });
    expect(r.assumed).toBe(true);
    expect(r.years).toEqual([2021, 2022]);
  });
  it('is unknown without dates', () => {
    expect(nestingSeasonFor({}).applies).toBeNull();
  });
});

describe('aroundRows and aroundSummary', () => {
  const item = (source: string, areaHa = 1) =>
    ({ item: { source, label: '', lon: 0, lat: 0, box: [0, 0, 0, 0], areaHa, year: 2024 }, km: 1, points: 1, dx: 0, dy: 0 }) as never;
  it('puts the evidence in a fixed order, number first, and words a summary from it', async () => {
    const { aroundRows, aroundSummary, noticeShare } = await import('./aroundPermit');
    const inRange = [...Array(10)].map(() => item('permit', 100)).concat([item('clearcut'), item('species')]);
    const rows = aroundRows({
      inRange,
      radiusKm: 3,
      windowYears: 10,
      context: { nesting: { redShare: 1, yellowShare: 0, protectedShare: 0, staleShare: 0 }, oldStands: { conifer100: 0.05, conifer150: 0, capped: false } } as never,
      insideZones: ['peatland: Lemmätsi madalsoo'],
      missingNestingCondition: true,
    });
    expect(rows.map((r) => r.key)).toEqual(['permit', 'clearcut', 'inside', 'nesting', 'species']);
    expect(rows[0].value).toBe('10');
    expect(rows[0].label).toContain('35%');
    expect(rows[3].label).toContain('no nesting condition');
    const share = noticeShare(inRange, 3);
    expect(aroundSummary(rows, 'high', share)).toBe(
      'Busy area: about a third of the forest around it is under felling notices. It overlaps Lemmätsi madalsoo (peatland). It lies in red nesting stands.',
    );
  });
});
