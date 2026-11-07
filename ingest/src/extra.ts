// Two extra public signals for the rank, both read live from the public GeoServer:
//  - old conifer stands (Metsaregister `eraldis`: pine/spruce aged 100+) under the notice
//  - sea/shore building-ban and water-protection zones the notice touches
// Limits: `eraldis` is a snapshot (Jan 2025): a stand already felled shows young or absent, so old notices are under-counted.
import { area, bbox as turfBbox, featureCollection, intersect } from '@turf/turf';

import { wfs } from './wfs';

export interface OldStands { conifer100: number; conifer150: number; any100: number; stands: number; capped: boolean }
export interface Shore { zones: string[] }

const poly = (g: any) => (g?.type === 'Polygon' || g?.type === 'MultiPolygon' ? { type: 'Feature' as const, properties: {}, geometry: g } : null);

/** Share (0-1) of the notice's own area that lies on stands of the given kind. */
export async function oldStandShares(focus: any): Promise<OldStands> {
  const [w, s, e, n] = turfBbox(focus);
  const j = await wfs('metsaregister', { typeNames: 'metsaregister:eraldis', count: '600', propertyName: 'keskm_vanus,peapuuliik_kood,shape', CQL_FILTER: `BBOX(shape,${w},${s},${e},${n},'EPSG:4326') AND keskm_vanus>=100` });
  const total = area(focus);
  const sum = { conifer100: 0, conifer150: 0, any100: 0 };
  for (const f of j.features ?? []) {
    const g = poly(f.geometry); if (!g || !total) continue;
    let a = 0;
    try { const x = intersect(featureCollection([focus, g] as any)); a = x ? area(x) : 0; } catch { continue; }
    if (!a) continue;
    const age = Number(f.properties?.keskm_vanus ?? 0), conifer = ['MA', 'KU'].includes(String(f.properties?.peapuuliik_kood));
    sum.any100 += a; if (conifer) { sum.conifer100 += a; if (age >= 150) sum.conifer150 += a; }
  }
  const cap = (x: number) => Math.min(1, x / total);
  return { conifer100: cap(sum.conifer100), conifer150: cap(sum.conifer150), any100: cap(sum.any100), stands: (j.features ?? []).length, capped: (j.features ?? []).length >= 600 };
}

const SHORE_LAYERS: [string, string][] = [['kma_avalik_veekogu_224_3017', 'shore building-ban zone'], ['kma_avalik_veekogu_224_3016', 'shore restriction zone'], ['kma_avalik_veekogu_224_3018', 'water-protection zone']];
const NEAR_M = 500;

/** Shore zones (sea-shore building ban, restriction, water protection) within NEAR_M of the notice's bounding box. */
export async function shoreZones(focus: any): Promise<Shore> {
  const [w0, s0, e0, n0] = turfBbox(focus);
  const dLat = NEAR_M / 111_000, dLon = NEAR_M / (111_000 * Math.cos((((s0 + n0) / 2) * Math.PI) / 180));
  const [w, s, e, n] = [w0 - dLon, s0 - dLat, e0 + dLon, n0 + dLat];
  const out = new Set<string>();
  await Promise.all(SHORE_LAYERS.map(async ([l, label]) => {
    try {
      const j = await wfs('kmanahtused', { typeNames: `kmanahtused:${l}`, count: '1', propertyName: 'klass', CQL_FILTER: `BBOX(shape,${w},${s},${e},${n},'EPSG:4326')` });
      if ((j.features ?? []).length) out.add(label);
    } catch { /* layer unavailable: no signal, not a negative */ }
  }));
  return { zones: [...out] };
}

export function extraPoints(o: OldStands, sh: Shore): number {
  return (o.conifer100 >= 0.5 ? 2 : o.conifer100 >= 0.2 ? 1 : 0) + (o.conifer150 >= 0.3 ? 1 : 0) + (sh.zones.length ? 1.5 : 0);
}
