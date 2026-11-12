// The area report and the feeds people can subscribe to, rebuilt after each nightly load:
//   public/areas.json            every designated area with notices since 2018: how much of it, how fast, what is new
//   public/feeds/area-<id>.xml   Atom feed of the new notices inside one area
//   public/feeds/county-<code>.xml   Atom feed of the new notices inside any designated area of one county
// No address is stored anywhere: a reader subscribes with a feed reader or a feed-to-email service of their choice.
// A notice counts for an area when its centre lies inside it, and counts whole. Public data only.
import { area as turfArea } from '@turf/turf';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { MIN_CONCENTRATION_ZONE_HA } from '../../src/config/accumulatedImpact';
import {
  AREA_FIRST_YEAR,
  CHALLENGE_DAYS,
  areaFeedPath,
  summariseNotices,
  type AreaEntry,
  type AreaNotice,
  type AreaReport,
} from '../../src/services/areaReport';
import type { Db } from './db';
import { typeName } from './digest';
import { wfsAll } from './wfs';

const SITE = (process.env.PLATFORM_URL ?? 'https://eko-guard-live.vercel.app').replace(/\/$/, '');
const DAY_MS = 86_400_000;
/** Notices this recent are listed in the report and in the feeds. */
const RECENT_DAYS = 60;

/** The designated-area layers that are measured. Key habitats and peatlands are left out: most are far under 10 ha. */
const LAYERS: { layerId: string; typeName: string; kind: string }[] = [
  { layerId: 'compensation', typeName: 'eelis:kr_hyvitusala', kind: 'compensation area' },
  { layerId: 'protected', typeName: 'eelis:kr_kaitseala', kind: 'protected area' },
  { layerId: 'hoiuala', typeName: 'eelis:kr_hoiuala', kind: 'conservation zone' },
  { layerId: 'natura', typeName: 'eelis:kr_loodusala', kind: 'Natura 2000' },
  { layerId: 'birds', typeName: 'eelis:kr_linnuala', kind: 'bird area' },
];

type Ring = number[][];
interface Shape { polys: Ring[][]; w: number; s: number; e: number; n: number }

function shapeOf(geometry: { type: string; coordinates: unknown }): Shape | null {
  const polys: Ring[][] =
    geometry.type === 'Polygon' ? [geometry.coordinates as Ring[]] : geometry.type === 'MultiPolygon' ? (geometry.coordinates as Ring[][]) : [];
  if (!polys.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of polys) for (const [x, y] of p[0]) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return { polys, w, s, e, n };
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Inside the outer ring of one of the polygons and not inside one of its holes. */
export function inShape(x: number, y: number, shape: Shape): boolean {
  if (x < shape.w || x > shape.e || y < shape.s || y > shape.n) return false;
  for (const p of shape.polys) {
    if (!inRing(x, y, p[0])) continue;
    let hole = false;
    for (let h = 1; h < p.length; h++) if (inRing(x, y, p[h])) { hole = true; break; }
    if (!hole) return true;
  }
  return false;
}

interface Notice { id: string; lon: number; lat: number; areaHa: number; approved: string; t: number; types: string | null; mkood: string | null }

const CELL = 0.05;
const cellOf = (lon: number, lat: number) => `${Math.floor(lon / CELL)}:${Math.floor(lat / CELL)}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface FeedItem extends AreaNotice { place: string }

/** One Atom feed. Its dates come from the notices, not from the clock, so the file only changes when its notices do. */
export function atomFeed(id: string, title: string, items: FeedItem[]): string {
  const updated = items.length ? `${items[0].approved}T00:00:00Z` : `${AREA_FIRST_YEAR}-01-01T00:00:00Z`;
  const entries = items.map((n) => {
    const closes = new Date(Date.parse(`${n.approved}T00:00:00Z`) + CHALLENGE_DAYS * DAY_MS).toISOString().slice(0, 10);
    const link = `${SITE}/?permit=${encodeURIComponent(n.id)}`;
    return `  <entry>
    <id>urn:cumulus:notice:${esc(n.id)}:${esc(id)}</id>
    <title>${esc(`${n.type}, ${n.areaHa ?? '?'} ha, approved ${n.approved}`)}</title>
    <updated>${n.approved}T00:00:00Z</updated>
    <link href="${esc(link)}"/>
    <summary>${esc(`Notice ${n.id} in ${n.place}. The window to challenge it closes about ${closes} (an estimate: ${CHALLENGE_DAYS} days from approval; check the decision). A screening aid, not a finding that the notice is unlawful.`)}</summary>
  </entry>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:cumulus:feed:${esc(id)}</id>
  <title>${esc(title)}</title>
  <updated>${updated}</updated>
  <author><name>Cumulus</name></author>
  <link href="${esc(SITE)}/"/>
${entries.join('\n')}
</feed>
`;
}

export interface AreasResult { measured: number; listed: number; feeds: number; file: string }

export async function buildAreas(db: Db, outDir: string, log: (s: string) => void = console.log): Promise<AreasResult> {
  const now = Date.now();
  const counties = new Map<string, string>((await db.query('SELECT mkood, name FROM county')).rows.map((r) => [r.mkood as string, r.name as string]));

  const read = await db.query({
    text: `SELECT id, lon, lat, coalesce(area_ha, 0)::float, approved::text, types, mkood FROM notice
           WHERE approved >= $1 AND lon IS NOT NULL AND lat IS NOT NULL`,
    values: [`${AREA_FIRST_YEAR}-01-01`],
    rowMode: 'array',
  });
  const notices: Notice[] = (read.rows as unknown[][]).map((r) => ({
    id: r[0] as string, lon: r[1] as number, lat: r[2] as number, areaHa: r[3] as number,
    approved: r[4] as string, t: Date.parse(`${r[4] as string}T00:00:00Z`), types: r[5] as string | null, mkood: r[6] as string | null,
  }));
  const grid = new Map<string, number[]>();
  notices.forEach((n, i) => { const k = cellOf(n.lon, n.lat); const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]); });
  log(`${notices.length.toLocaleString()} notices since ${AREA_FIRST_YEAR}`);

  const areas: AreaEntry[] = [];
  const countyItems = new Map<string, Map<string, FeedItem>>();
  let measured = 0;
  const seen = new Set<string>();
  const twins = new Map<string, AreaEntry>();

  for (const layer of LAYERS) {
    const feats = await wfsAll('eelis', layer.typeName, {}, 500);
    log(`${layer.kind}: ${feats.length} areas`);
    for (const f of feats) {
      const shape = f.geometry ? shapeOf(f.geometry) : null;
      if (!shape) continue;
      const ha = turfArea(f) / 10_000;
      if (ha < MIN_CONCENTRATION_ZONE_HA) continue;
      const p = f.properties ?? {};
      let id = String(p.kr_kood ?? `${layer.layerId}-${p.sys_id ?? p.id}`);
      if (seen.has(id)) id = `${id}-${layer.layerId}-${p.sys_id ?? p.id}`;
      seen.add(id);
      measured += 1;

      const inside: Notice[] = [];
      for (let cx = Math.floor(shape.w / CELL); cx <= Math.floor(shape.e / CELL); cx++) {
        for (let cy = Math.floor(shape.s / CELL); cy <= Math.floor(shape.n / CELL); cy++) {
          for (const i of grid.get(`${cx}:${cy}`) ?? []) if (inShape(notices[i].lon, notices[i].lat, shape)) inside.push(notices[i]);
        }
      }
      if (!inside.length) continue;

      const name = String(p.nimi ?? p.name ?? layer.kind);
      // The same ground often carries several designations with one outline (a park that is also a Natura site and a
      // bird area). List it once, under the first layer, and name the others on it.
      const twinKey = `${Math.round(ha * 10)}|${shape.w.toFixed(5)}|${shape.s.toFixed(5)}|${shape.e.toFixed(5)}|${shape.n.toFixed(5)}|${inside.length}`;
      const twin = twins.get(twinKey);
      if (twin) {
        (twin.also ??= []).push(`${layer.kind}: ${name}`);
        continue;
      }

      const byCounty = new Map<string, number>();
      for (const n of inside) if (n.mkood) byCounty.set(n.mkood, (byCounty.get(n.mkood) ?? 0) + 1);
      const topCounty = [...byCounty.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const fresh = inside.filter((n) => now - n.t <= RECENT_DAYS * DAY_MS && n.t <= now).sort((a, b) => (a.approved < b.approved ? 1 : a.approved > b.approved ? -1 : a.id < b.id ? -1 : 1));
      const recent: AreaNotice[] = fresh.map((n) => ({ id: n.id, approved: n.approved, type: typeName(n.types), areaHa: Math.round(n.areaHa * 10) / 10 }));

      areas.push({
        id, name, layerId: layer.layerId, kind: layer.kind,
        ha: Math.round(ha * 10) / 10,
        lat: Math.round(((shape.s + shape.n) / 2) * 1e5) / 1e5,
        lon: Math.round(((shape.w + shape.e) / 2) * 1e5) / 1e5,
        county: topCounty ? counties.get(topCounty) ?? null : null,
        ...summariseNotices(ha, inside.map((n) => ({ areaHa: n.areaHa, t: n.t })), now),
        recent: recent.slice(0, 8),
      });
      twins.set(twinKey, areas[areas.length - 1]);

      fresh.forEach((n, i) => {
        if (!n.mkood) return;
        const m = countyItems.get(n.mkood) ?? new Map<string, FeedItem>();
        if (!m.has(n.id)) m.set(n.id, { ...recent[i], place: `${name} (${layer.kind})` });
        countyItems.set(n.mkood, m);
      });
      (areas[areas.length - 1] as AreaEntry & { _feed?: FeedItem[] })._feed = recent.slice(0, 50).map((r) => ({ ...r, place: `${name} (${layer.kind})` }));
    }
  }

  const feedDir = path.join(outDir, 'feeds');
  mkdirSync(feedDir, { recursive: true });
  for (const f of readdirSync(feedDir)) if (f.endsWith('.xml')) rmSync(path.join(feedDir, f));
  let feeds = 0;
  for (const a of areas as (AreaEntry & { _feed?: FeedItem[] })[]) {
    writeFileSync(path.join(outDir, areaFeedPath(a.id)), atomFeed(`area:${a.id}`, `Cumulus: new felling notices in ${a.name} (${a.kind})`, a._feed ?? []));
    delete a._feed;
    feeds += 1;
  }
  for (const [mkood, name] of counties) {
    const items = [...(countyItems.get(mkood)?.values() ?? [])].sort((a, b) => (a.approved < b.approved ? 1 : a.approved > b.approved ? -1 : a.id < b.id ? -1 : 1)).slice(0, 100);
    writeFileSync(path.join(feedDir, `county-${mkood}.xml`), atomFeed(`county:${mkood}`, `Cumulus: new felling notices inside designated areas, ${name}`, items));
    feeds += 1;
  }

  areas.sort((a, b) => b.n90 - a.n90 || b.ha12m - a.ha12m || a.name.localeCompare(b.name));
  const report: AreaReport = { generatedAt: new Date(now).toISOString(), firstYear: AREA_FIRST_YEAR, measured, areas };
  const file = path.join(outDir, 'areas.json');
  writeFileSync(file, JSON.stringify(report));
  return { measured, listed: areas.length, feeds, file };
}
