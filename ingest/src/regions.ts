import { bbox as turfBbox, booleanPointInPolygon } from '@turf/turf';

import { wfsAll } from './wfs';

export interface County { mkood: string; name: string }
export interface Municipality { okood: string; mkood: string; name: string }
export interface Settlement { akood: string; okood: string; name: string; geometry: any }
export interface Regions { counties: County[]; municipalities: Municipality[]; settlements: Settlement[]; exported: string | null }
export interface RegionTag { akood: string; settlement: string; okood: string; municipality: string; mkood: string; county: string }

/** County, municipality and settlement boundaries (EHAK, Keskkonnaamet / Maa- ja Ruumiamet), a few thousand polygons. */
export async function fetchRegions(): Promise<Regions> {
  const [c, o, a] = await Promise.all([
    wfsAll('baasandmed', 'baasandmed:ehak_maakond', { propertyName: 'mkood,nimi,eksport' }, 100),
    wfsAll('baasandmed', 'baasandmed:ehak_omavalitsus', { propertyName: 'okood,nimi,mkood,eksport' }, 200),
    wfsAll('baasandmed', 'baasandmed:ehak_asustus', {}, 500, 'akood'),
  ]);
  return {
    counties: c.map((f) => ({ mkood: String(f.properties.mkood), name: String(f.properties.nimi) })),
    municipalities: o.map((f) => ({ okood: String(f.properties.okood), mkood: String(f.properties.mkood), name: String(f.properties.nimi) })),
    settlements: a.filter((f) => f.geometry).map((f) => ({ akood: String(f.properties.akood), okood: String(f.properties.okood), name: String(f.properties.nimi), geometry: f.geometry })),
    exported: c[0]?.properties?.eksport ? String(c[0].properties.eksport).slice(0, 10) : null,
  };
}

/**
 * A point to its settlement, municipality and county. Settlement polygons tile the land, so the first polygon that
 * contains the point wins; a bounding-box grid keeps the lookup fast. Points at sea or outside Estonia give null.
 */
export function buildTagger(r: Pick<Regions, 'counties' | 'municipalities' | 'settlements'>) {
  const county = new Map(r.counties.map((c) => [c.mkood, c.name]));
  const muni = new Map(r.municipalities.map((m) => [m.okood, m]));
  const CELL = 0.1; // degrees
  const cells = new Map<string, number[]>();
  const boxes = r.settlements.map((s) => turfBbox({ type: 'Feature', properties: {}, geometry: s.geometry }));
  boxes.forEach((b, i) => {
    for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++)
      for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) {
        const k = `${x}:${y}`;
        (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
      }
  });
  return (lon: number, lat: number): RegionTag | null => {
    for (const i of cells.get(`${Math.floor(lon / CELL)}:${Math.floor(lat / CELL)}`) ?? []) {
      const b = boxes[i];
      if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
      const s = r.settlements[i];
      let inside = false;
      try { inside = booleanPointInPolygon([lon, lat], { type: 'Feature', properties: {}, geometry: s.geometry }); } catch { /* bad ring: skip */ }
      if (!inside) continue;
      const m = muni.get(s.okood);
      return { akood: s.akood, settlement: s.name, okood: s.okood, municipality: m?.name ?? '', mkood: m?.mkood ?? '', county: county.get(m?.mkood ?? '') ?? '' };
    }
    return null;
  };
}
