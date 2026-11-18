import { describe, expect, it } from 'vitest';

import { fetchContext, findNestingCondition, readContext } from './contextLayers';

describe('findNestingCondition', () => {
  it('returns null when the text never mentions nesting', () => {
    expect(findNestingCondition('Metsateatis on kooskõlas metsaseadusega. Raie tohib teha kehtivusaja jooksul.')).toBeNull();
  });

  it('reads a named species as a specific condition', () => {
    const c = findNestingCondition('Raielangi lähedal asub kalakotka pesa. Raiet ei tohi teha pesapuu 150 m raadiuses.');
    expect(c?.kind).toBe('specific');
  });

  it('reads a date limit tied to nesting as specific', () => {
    const c = findNestingCondition('Raiet tohib teha ainult väljaspool pesitsusaega, st 1. septembrist 14. märtsini.');
    expect(c?.kind).toBe('specific');
  });

  it('treats the general nest-protection law as standard text, not a condition', () => {
    const c = findNestingCondition(
      'Looduskaitseseaduse (LKS §55 lg 6¹) alusel on keelatud looduslikult esinevate lindude pesade ja munade tahtlik hävitamine.',
    );
    expect(c?.kind).toBe('general');
  });

  it('treats the standard "peak nesting period" sentence as general', () => {
    const c = findNestingCondition('Lindude pesitsuse kõrgperiood on 15. aprillist 15. juulini, sel ajal raietöid ei tehta.');
    expect(c?.kind).toBe('general');
  });

  it('does not split a sentence after a date like "15. märtsist"', () => {
    const c = findNestingCondition('Pesitsusaja piirangu tõttu ei tohi raiuda 15. märtsist 31. augustini.');
    expect(c?.kind).toBe('specific');
    expect(c?.text).toContain('15. märtsist');
  });

  it('shortens very long sentences', () => {
    const long = `Pesitsusaja ${'väga '.repeat(80)}piirang kehtib.`;
    expect(findNestingCondition(long)!.text.length).toBeLessThanOrEqual(220);
  });
});

describe('readContext: old stands and sea-shore zones', () => {
  const square = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });
  const focus = { type: 'Feature', properties: { id: 'T', approvedAtMs: Date.parse('2025-03-01') }, geometry: square(24.8, 58.1, 24.81, 58.11) } as never;
  const feat = (g: ReturnType<typeof square>, properties: Record<string, unknown>) => ({ type: 'Feature' as const, geometry: g, properties });
  const empty = { nesting: [], roads: [], water: [], oldStands: [], seashore: [], failed: [] as string[], truncated: [] as string[] };

  it('measures the share of the permit on old conifer stands, and the 150+ part separately', () => {
    // left half 120 years, a quarter 160 years, right quarter none
    const data = { ...empty, oldStands: [feat(square(24.8, 58.1, 24.805, 58.11), { keskm_vanus: 120 }), feat(square(24.805, 58.1, 24.8075, 58.11), { keskm_vanus: 160 })] };
    const r = readContext(focus, data, 3).oldStands!;
    expect(r.conifer100).toBeGreaterThan(0.7);
    expect(r.conifer100).toBeLessThan(0.8);
    expect(r.conifer150).toBeGreaterThan(0.2);
    expect(r.conifer150).toBeLessThan(0.3);
  });

  it('reports null, not zero, when the stand layer failed to load', () => {
    expect(readContext(focus, { ...empty, failed: ['Old conifer stands'] }, 3).oldStands).toBeNull();
  });

  it('names a sea-shore zone within 500 m and ignores one 2 km away', () => {
    const near = feat(square(24.8115, 58.1, 24.82, 58.11), { zone: 'Sea-shore building-ban zone' }); // about 70 m east of the permit
    const far = feat(square(24.84, 58.1, 24.85, 58.11), { zone: 'Sea-shore water-protection zone' }); // about 1.6 km east
    expect(readContext(focus, { ...empty, seashore: [near, far] }, 3).seashore!.zones).toEqual(['Sea-shore building-ban zone']);
  });

  it('reports null when a sea-shore layer failed, so "no zone" is never claimed', () => {
    expect(readContext(focus, { ...empty, failed: ['Sea-shore restriction zone'] }, 3).seashore).toBeNull();
  });
});

describe('readContext: v6 signals', () => {
  const square = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });
  const pt = (lon: number, lat: number) => ({ type: 'Point' as const, coordinates: [lon, lat] });
  const focus = { type: 'Feature', properties: { id: 'T', approvedAtMs: Date.parse('2025-03-01') }, geometry: square(24.8, 58.1, 24.81, 58.11) } as never;
  const feat = (g: object, properties: Record<string, unknown>) => ({ type: 'Feature' as const, geometry: g as never, properties });
  const empty = { nesting: [], roads: [], water: [], oldStands: [], seashore: [], failed: [] as string[], truncated: [] as string[] };
  const fetched = { ...empty, keyHabitats: [], recreation: [], greenNetwork: [], buildings: 0 };

  it('leaves the signals undefined when they were not fetched, so older callers are unaffected', () => {
    const r = readContext(focus, empty, 3);
    expect([r.people, r.recreation, r.keyHabitat, r.greenNetwork]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('passes the building count through, and reads a failed count as not measured', () => {
    expect(readContext(focus, { ...fetched, buildings: 42 }, 3).people).toEqual({ buildings: 42 });
    expect(readContext(focus, { ...fetched, buildings: null }, 3).people).toBeNull();
  });

  it('names a trail within 1 km and ignores a plan recreation area 1 km away (its limit is 300 m)', () => {
    const trail = feat(pt(24.82, 58.105), { kind: 'RMK hiking trail', nimi: 'Rada' }); // about 600 m east
    const plan = feat(square(24.825, 58.1, 24.83, 58.11), { kind: 'recreation area in the general plan' }); // about 900 m east
    expect(readContext(focus, { ...fetched, recreation: [trail, plan] }, 3).recreation!.near).toEqual(['RMK hiking trail: Rada']);
  });

  it('tells a key habitat next to the permit from one it overlaps', () => {
    const beside = feat(square(24.8115, 58.1, 24.815, 58.11), {}); // about 90 m east
    expect(readContext(focus, { ...fetched, keyHabitats: [beside] }, 3).keyHabitat).toEqual({ near: true, overlaps: false });
    const over = feat(square(24.805, 58.1, 24.815, 58.11), {});
    expect(readContext(focus, { ...fetched, keyHabitats: [over] }, 3).keyHabitat).toEqual({ near: true, overlaps: true });
  });

  it('v7: names a town within 1 km, not one 2 km away, and finds a valuable landscape within 100 m', () => {
    const town = feat(square(24.82, 58.1, 24.83, 58.11), { nimi: 'Küla', kind: 'town or village' }); // about 500 m east
    const far = feat(square(24.845, 58.1, 24.85, 58.11), { nimi: 'Kaugel', kind: 'town or village' }); // about 2 km east
    const plan = feat(square(24.8115, 58.1, 24.815, 58.11), { kind: 'settlement area in the general plan' });
    const r = readContext(focus, { ...fetched, settlements: [town, far, plan], landscapes: [feat(square(24.8115, 58.1, 24.815, 58.11), {})] }, 3);
    expect(r.settlement).toEqual({ near: ['Küla', 'settlement area in the general plan'] });
    expect(r.landscape).toEqual({ inside: true });
    const failedR = readContext(focus, { ...fetched, settlements: [], landscapes: [], failed: ['Valuable landscapes in general plans'] }, 3);
    expect([failedR.settlement, failedR.landscape]).toEqual([{ near: [] }, null]);
  });

  it('reads the green network from the permit centre, and failed layers as null', () => {
    expect(readContext(focus, { ...fetched, greenNetwork: [feat(square(24.79, 58.09, 24.82, 58.12), {})] }, 3).greenNetwork).toEqual({ inside: true });
    const r = readContext(focus, { ...fetched, failed: ['Green network in general plans', 'Key habitats', 'Health trails'] }, 3);
    expect([r.greenNetwork, r.keyHabitat, r.recreation]).toEqual([null, null, null]);
  });
});

describe('stand request', () => {
  it('quotes the coordinate system inside the CQL box, which the server requires', async () => {
    const urls: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (u: string) => { urls.push(String(u)); return new Response(JSON.stringify({ features: [] }), { status: 200 }); }) as typeof fetch;
    try { await fetchContext(24.4, 58.0, 3, new AbortController().signal); } finally { globalThis.fetch = real; }
    const stands = decodeURIComponent(urls.find((u) => u.includes('eraldis')) ?? '');
    expect(stands).toContain("'EPSG:4326') AND keskm_vanus>=100");
    expect(stands).not.toContain('bbox=');
  });
});

describe('bboxOf', () => {
  it('gives the same box as turf and remembers it per feature', async () => {
    const { bboxOf } = await import('./contextLayers');
    const f = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Polygon' as const, coordinates: [[[24, 58], [25, 58], [25, 59], [24, 59], [24, 58]]] },
    };
    const a = bboxOf(f);
    expect(a).toEqual([24, 58, 25, 59]);
    expect(bboxOf(f)).toBe(a);
  });
});
