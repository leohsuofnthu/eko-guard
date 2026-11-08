import { describe, expect, it } from 'vitest';

import { DEFAULT_IMPACT_SETTINGS } from '../config/accumulatedImpact';
import type { PermitFeature, ProtectedZoneFeature } from '../types';
import type { ContextData } from './contextLayers';
import type { PressureItem } from './pressureLayers';
import { screenNotice, type ScreeningData } from './screenNotice';

const LON = 24.8;
const LAT = 58.1;
const DAY = 86_400_000;
const APPROVED = Date.parse('2024-01-20T00:00:00Z'); // an old notice: must be judged as of this date, not today

function square(half: number, props: Record<string, unknown>) {
  const dLon = half * 1.9;
  return {
    type: 'Feature' as const,
    properties: props,
    geometry: { type: 'Polygon' as const, coordinates: [[[LON - dLon, LAT - half], [LON + dLon, LAT - half], [LON + dLon, LAT + half], [LON - dLon, LAT + half], [LON - dLon, LAT - half]]] },
  };
}
const focus = {
  ...square(0.0005, {}),
  properties: { id: 'FOCUS', type: 'LR', workCode: 'LR', area: '2 ha', approvedAt: '2024-01-20', approvedAtMs: APPROVED, validUntil: '2025-01-20', validUntilMs: APPROVED + 365 * DAY },
} as unknown as PermitFeature;
const zone = square(0.005, { name: 'Test hüvitusala', layerId: 'compensation', category: '', source: '' }) as unknown as ProtectedZoneFeature;
// eight notices approved in the month before the focus notice, inside the zone
const neighbours = Array.from({ length: 8 }, (_, i) => ({
  source: 'permit', id: `N${i}`, areaHa: 2, lat: LAT + (i - 4) * 0.0008, lon: LON, year: 2024, weight: 1,
  date: new Date(APPROVED - (i + 1) * 3 * DAY).toISOString().slice(0, 10), box: [LON, LAT, LON, LAT], label: `N${i}`, code: 'LR',
})) as unknown as PressureItem[];
const emptyContext: ContextData = { nesting: [], roads: [], water: [], oldStands: [], seashore: [], failed: [], truncated: [] };
const data = (over: Partial<ScreeningData> = {}): ScreeningData => ({
  pressure: { items: neighbours, failed: [], truncated: [] },
  context: emptyContext,
  zones: { zones: [zone], failed: [] },
  ...over,
});

describe('screenNotice', () => {
  it('measures a designated area as of the approval date, not today', () => {
    const s = screenNotice(focus, data(), DEFAULT_IMPACT_SETTINGS);
    const c = s.conc.zones.find((z) => z.name === 'Test hüvitusala');
    expect(c).toBeDefined();
    // all eight neighbours fall in the 6 months and 90 days before approval; measured from today they would not
    expect(c!.share6m).toBeGreaterThan(0);
    expect(c!.n90).toBe(8);
  });

  it('gives the look-first rank its reasons: inside the area, clear-felling, area already cut', () => {
    const s = screenNotice(focus, data(), DEFAULT_IMPACT_SETTINGS);
    const keys = s.triage.parts.map((p) => p.key);
    expect(keys).toEqual(expect.arrayContaining(['inside', 'clear', 'concentration']));
    expect(s.inside).toEqual(['compensation area: Test hüvitusala']);
    expect(s.triage.rank).toBeGreaterThan(0);
  });

  it('checks a notice loaded on its own against the protected areas (sensitivity high, with the reason)', () => {
    // loadPermit returns status "safe"; without this check a notice inside a protected area read as "none"
    const s = screenNotice(focus, data(), DEFAULT_IMPACT_SETTINGS);
    expect(s.assessment.sensitivity).toBe('high');
    expect(s.assessment.sensitivityReasons.join(' ')).toMatch(/overlaps.*Test hüvitusala/);
    const outside = screenNotice(focus, data({ zones: { zones: [], failed: [] } }), DEFAULT_IMPACT_SETTINGS);
    expect(outside.assessment.sensitivity).toBe('none');
  });

  it('names the dense area in the suggested action instead of "nothing stands out"', () => {
    const s = screenNotice(focus, data(), DEFAULT_IMPACT_SETTINGS);
    expect(s.assessment.action).toMatch(/Test hüvitusala/);
  });

  it('reports layers that failed as not measured, never as nothing found', () => {
    const s = screenNotice(focus, data({ zones: { zones: [], failed: ['compensation'] } }), DEFAULT_IMPACT_SETTINGS);
    expect(s.triage.notMeasured).toContain('designated areas (compensation)');
    expect(s.triage.parts.map((p) => p.key)).not.toContain('inside');
  });

  it('adds caller-held notices (the stored copy) to the live ones', () => {
    const s = screenNotice(focus, data({ pressure: { items: [], failed: [], truncated: [] } }), DEFAULT_IMPACT_SETTINGS, neighbours);
    expect(s.items).toHaveLength(8);
    expect(s.conc.zones[0]?.n90).toBe(8);
  });
});
