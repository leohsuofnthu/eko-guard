import { describe, expect, it } from 'vitest';

import type { PermitFeature, ProtectedZoneCollection } from '../types';
import { designationConcentration } from './designationConcentration';
import type { PressureItem } from './pressureLayers';

const LON = 24.8;
const LAT = 58.1;
const NOW = Date.parse('2026-11-07T00:00:00Z');
const DAY = 86_400_000;

/** A square centred on the permit, `half` degrees of latitude each way. */
function square(half: number, props: Record<string, unknown>) {
  const dLon = half * 1.9;
  return {
    type: 'Feature' as const,
    properties: props,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [[[LON - dLon, LAT - half], [LON + dLon, LAT - half], [LON + dLon, LAT + half], [LON - dLon, LAT + half], [LON - dLon, LAT - half]]],
    },
  };
}
const focus = square(0.0005, { id: 'FOCUS' }) as unknown as PermitFeature;
const zones = (...z: ReturnType<typeof square>[]) => ({ type: 'FeatureCollection', features: z }) as unknown as ProtectedZoneCollection;
const notice = (id: string, areaHa: number, daysAgo: number, dLat = 0): PressureItem =>
  ({ source: 'permit', id, areaHa, lat: LAT + dLat, lon: LON, date: new Date(NOW - daysAgo * DAY).toISOString().slice(0, 10) }) as unknown as PressureItem;

describe('designationConcentration', () => {
  it('returns nothing without zones', () => {
    expect(designationConcentration(focus, null, [], 3, NOW)).toEqual({ zones: [], tooLarge: [] });
  });

  it('computes the share under notices since 2018 and in the last 6 months', () => {
    const z = square(0.005, { name: 'Small zone', layerId: 'compensation' }); // about 1.1 km tall
    const r = designationConcentration(focus, zones(z), [notice('a', 5, 30), notice('b', 5, 400), notice('FOCUS', 99, 1)], 3, NOW);
    expect(r.tooLarge).toEqual([]);
    expect(r.zones).toHaveLength(1);
    const c = r.zones[0];
    expect(c.name).toBe('Small zone');
    expect(c.ha2018).toBeCloseTo(10, 5); // the permit itself is excluded
    expect(c.ha6m).toBeCloseTo(5, 5);
    expect(c.n90).toBe(1);
    expect(c.share2018).toBeCloseTo(10 / c.zoneHa, 5);
    expect(c.share6m).toBeCloseTo(5 / c.zoneHa, 5);
  });

  it('ignores notices whose centre lies outside the area', () => {
    const z = square(0.005, { name: 'Small zone', layerId: 'compensation' });
    const r = designationConcentration(focus, zones(z), [notice('far', 50, 10, 0.05)], 3, NOW);
    expect(r.zones[0].ha2018).toBe(0);
  });

  it('reports an area bigger than the loaded box instead of a share', () => {
    const big = square(0.3, { name: 'Big park', layerId: 'protected' }); // far beyond +-3 km
    const r = designationConcentration(focus, zones(big), [notice('a', 5, 30)], 3, NOW);
    expect(r.zones).toEqual([]);
    expect(r.tooLarge).toEqual(['Big park']);
  });

  it('keeps at most the two smallest areas', () => {
    const r = designationConcentration(
      focus,
      zones(square(0.02, { name: 'C', layerId: 'natura' }), square(0.005, { name: 'A', layerId: 'compensation' }), square(0.01, { name: 'B', layerId: 'birds' })),
      [],
      3,
      NOW,
    );
    expect(r.zones.map((z) => z.name)).toEqual(['A', 'B']);
  });

  it('leaves out a patch under 10 ha, so it cannot read as dense or crowd out the real protected area', () => {
    const tiny = square(0.0008, { name: 'Tiny patch', layerId: 'peatlands' }); // about 3 ha
    const real = square(0.005, { name: 'Real area', layerId: 'protected' }); // about 125 ha
    // Notices that would fill the tiny patch completely if it were counted.
    const r = designationConcentration(focus, zones(tiny, real), [notice('a', 5, 400), notice('b', 5, 30)], 3, NOW);
    expect(r.zones.map((z) => z.name)).toEqual(['Real area']);
    expect(designationConcentration(focus, zones(tiny), [notice('a', 5, 400)], 3, NOW).zones).toEqual([]);
  });
});
