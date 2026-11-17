import { describe, expect, it } from 'vitest';

import { computeTriage, concentrationPoints, extraPoints, homesPoints, type TriageInput, v6Inputs } from './triageRank';

const base: TriageInput = { sensitivity: 'none', pressure: 'low', insideZones: [], missingCondition: false, clearFelling: false, concentration: [] };

describe('triage rank', () => {
  it('is zero for an ordinary notice and has no parts', () => {
    expect(computeTriage(base)).toEqual({ rank: 0, parts: [], notMeasured: [] });
  });

  it('adds up exactly the parts it lists', () => {
    const t = computeTriage({
      ...base, sensitivity: 'medium', pressure: 'high', insideZones: ['natura: A', 'protected: B'], missingCondition: true, clearFelling: true,
      concentration: [{ name: 'Reiu', layerId: 'compensation', zoneHa: 450, ha2018: 120, share2018: 0.27, ha6m: 0, share6m: 0, n90: 12 }],
      oldStands: { conifer100: 1, conifer150: 0.6, capped: false }, seashore: { zones: ['shore restriction zone'] },
    });
    expect(t.rank).toBeCloseTo(t.parts.reduce((s, p) => s + p.points, 0));
    // sensitivity 3 + pressure 4 + inside 3 + nesting 3 + clear 1 + concentration (2.5 + 1.5) + old stands (2 + 1) + shore 1.5
    expect(t.rank).toBeCloseTo(3 + 4 + 3 + 3 + 1 + 4 + 3 + 1.5);
    expect(t.parts.map((p) => p.key)).toEqual(['sensitivity', 'pressure', 'inside', 'nesting', 'clear', 'concentration', 'oldstands', 'seashore']);
  });

  it('v6: gives points for homes nearby, state clear-felling, a key habitat nearby, recreation and a green network', () => {
    const t = computeTriage({
      ...base, clearFelling: true, buildingsNear: 35, stateForest: true, keyHabitatNear: true, recreationNear: ['health trail: A'], greenNetwork: true,
    });
    // clear 1 + homes 3 + state 1 + key habitat 1 + recreation 1 + green network 0.5
    expect(t.rank).toBeCloseTo(7.5);
    expect(t.parts.map((p) => p.key)).toEqual(['clear', 'homes', 'state', 'keyhabitat', 'recreation', 'greennetwork']);
    expect(t.parts.find((p) => p.key === 'homes')!.why).toBe('35 buildings within about 500 m');
  });

  it('v6: scales homes nearby, and gives nothing for state forest or green network without clear-felling', () => {
    expect(homesPoints(9)).toBe(0);
    expect(homesPoints(10)).toBe(2);
    expect(homesPoints(30)).toBe(3);
    expect(homesPoints(null)).toBe(0);
    expect(computeTriage({ ...base, stateForest: true, greenNetwork: true }).rank).toBe(0);
  });

  it('v6: reads the context the same way for the map and the servers', () => {
    const focus = { properties: { ownership: 'state' } } as never;
    const ctx = {
      people: { buildings: 12 }, recreation: null, keyHabitat: { near: true, overlaps: true }, greenNetwork: { inside: false },
    } as never;
    expect(v6Inputs(focus, ctx)).toEqual({
      buildingsNear: 12, recreationNear: null, keyHabitatNear: false, stateForest: true, greenNetwork: false,
      settlementNear: null, valuableLandscape: null,
      notMeasured: ['recreation sites and trails'],
    });
  });

  it('v7: a point for a town or village within 1 km and a point for a valuable landscape, for any felling', () => {
    const t = computeTriage({ ...base, settlementNear: ['Märjamaa alev'], valuableLandscape: true });
    expect(t.parts.map((p) => [p.key, p.points])).toEqual([['settlement', 1], ['landscape', 1]]);
    expect(t.rank).toBe(2);
    expect(computeTriage({ ...base, settlementNear: [], valuableLandscape: false }).rank).toBe(0);
    expect(v6Inputs({ properties: {} } as never, { settlement: null, landscape: null } as never).notMeasured).toEqual([
      'towns and villages nearby', 'valuable landscapes',
    ]);
  });

  it('counts at most three designated areas', () => {
    expect(computeTriage({ ...base, insideZones: ['a', 'b', 'c', 'd', 'e'] }).rank).toBe(4.5);
  });

  it('takes the worst designated area, capped at 7', () => {
    const z = (share2018: number, share6m: number, n90: number) => ({ share2018, share6m, n90 });
    expect(concentrationPoints([z(0.05, 0, 0), z(0.4, 0.1, 20)])).toBe(7);
    expect(concentrationPoints([])).toBe(0);
  });

  it('lists what could not be measured instead of reading it as nothing found', () => {
    expect(computeTriage({ ...base, notMeasured: ['sea-shore zones'] }).notMeasured).toEqual(['sea-shore zones']);
  });

  it('gives no points for a layer that failed to load', () => {
    expect(extraPoints(null, null)).toBe(0);
    expect(extraPoints(undefined, undefined)).toBe(0);
  });
});

describe('layersForRank', () => {
  it('turns on nearby activity and the layer behind each reason that adds points', async () => {
    const { layersForRank } = await import('../config/basemaps');
    const on = layersForRank([
      { key: 'nesting', points: 3 },
      { key: 'oldstands', points: 0 },
      { key: 'seashore', points: 1.5 },
      { key: 'sensitivity', points: 6 },
    ]);
    expect(on.dots).toBe(true);
    expect(on.nesting).toBe(true);
    expect(on.water).toBe(true);
    expect(on.oldstands).toBe(false);
    expect(on.trails).toBe(false);
  });
});
