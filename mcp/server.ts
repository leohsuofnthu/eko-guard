import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { area as turfArea, bbox as turfBbox, centroid, booleanPointInPolygon, point } from '@turf/turf';

// ---- fetch shim: the app's relative /api/* URLs -> the public GeoServer (no proxy needed server-side)
const GS = 'https://gsavalik.envir.ee/geoserver';
const realFetch = globalThis.fetch;
globalThis.fetch = ((u: any, o?: any) => {
  if (typeof u === 'string' && u.startsWith('/api/geoserver/')) u = GS + u.slice('/api/geoserver'.length);
  else if (typeof u === 'string' && u.startsWith('/api/eelis/')) u = GS + '/eelis' + u.slice('/api/eelis'.length);
  else if (typeof u === 'string' && u.startsWith('/api/metsaregister/')) u = GS + '/metsaregister' + u.slice('/api/metsaregister'.length);
  return realFetch(u, o);
}) as typeof fetch;

// ---- reuse the app's scoring code unchanged
import { fetchPressureNear } from '../src/services/pressureLayers';
import { findNestingCondition } from '../src/services/contextLayers';
import { loadPermit } from '../src/services/permitLookup';
import { fetchScreeningData, screenNotice } from '../src/services/screenNotice';
import { DEFAULT_IMPACT_SETTINGS } from '../src/config/accumulatedImpact';
import { platform } from './links';
import { registerStoredTools, storedPool } from './stored';

const UA = 'cumulus-mcp/0.1 (public-data screening)';
const ZONE_LAYERS: [string, string][] = [
  ['birds', 'eelis:kr_linnuala'], ['peatlands', 'eelis:sood'], ['vep', 'eelis:kr_vep'], ['natura', 'eelis:kr_loodusala'],
  ['protected', 'eelis:kr_kaitseala'], ['hoiuala', 'eelis:kr_hoiuala'], ['compensation', 'eelis:kr_hyvitusala'],
];

async function wfs(path: string, params: Record<string, string>) {
  const q = new URLSearchParams({ service: 'WFS', version: '2.0.0', request: 'GetFeature', outputFormat: 'application/json', srsName: 'EPSG:4326', ...params });
  const r = await realFetch(`${GS}/${path}/ows?${q}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`WFS ${r.status}`);
  return (await r.json()) as any;
}

// ---- tiny TTL cache (per process) so repeated questions about one permit are instant
const cache = new Map<string, { t: number; v: any }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}

async function assessPermit(id: string, radiusKm: number, windowYears: number) {
  return cached(`assess|${id}|${radiusKm}|${windowYears}`, 3600_000, async () => {
    const focus = await cached(`permit|${id}`, 3600_000, () => loadPermit(id));
    if (!focus) return null;
    const [lon, lat] = centroid(focus).geometry.coordinates as [number, number];
    const settings = { ...DEFAULT_IMPACT_SETTINGS, radiusKm, windowYears };
    // The same fetches and scoring as the stored scores (src/services/screenNotice.ts), with the map's box sizes.
    const data = await fetchScreeningData(lon, lat, radiusKm, AbortSignal.timeout(60_000));
    const sc = screenNotice(focus, data, settings);
    return { focus, lon, lat, a: sc.assessment, impact: sc.impact, pressure: data.pressure, ctx: sc.ctx, conc: sc.conc, triage: sc.triage };
  });
}

const text = (o: unknown) => ({ content: [{ type: 'text' as const, text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] });
const osm = (lat: number, lon: number) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=14/${lat.toFixed(5)}/${lon.toFixed(5)}`;
const LICENCE = 'Data: Estonian Forest Register (Metsaregister), Keskkonnaamet/EELIS, Maa- ja Ruumiamet (ETAK) via public WFS, CC BY 4.0. Screening aid only, not a legal finding.';


// ---- notice search: filters on the public notice layers (valid + archive), grouped to one row per notice number
type Box = { w: number; s: number; e: number; n: number };
async function placeBox(query: string): Promise<{ name: string; box: Box; alternatives: string[] } | null> {
  return cached(`placebox|${query}`, 24 * 3600_000, async () => {
    const q = new URLSearchParams({ q: query, format: 'jsonv2', countrycodes: 'ee', limit: '3' });
    const res = await realFetch(`https://nominatim.openstreetmap.org/search?${q}`, { headers: { 'User-Agent': UA } });
    const all = (await res.json()) as any[]; const x = all[0];
    if (!x) return null;
    const alternatives = all.slice(1).map((y) => `${y.display_name} (${(+y.lat).toFixed(3)}, ${(+y.lon).toFixed(3)})`);
    const [s, n, w, e] = (x.boundingbox as string[]).map(Number);
    const cLat = +x.lat, cLon = +x.lon, minHalfLat = 0.01; // at least ~1 km each way
    const box = { w: Math.min(w, cLon - minHalfLat * 1.8), e: Math.max(e, cLon + minHalfLat * 1.8), s: Math.min(s, cLat - minHalfLat), n: Math.max(n, cLat + minHalfLat) };
    return { name: String(x.display_name), box, alternatives };
  });
}
function pointBox(lat: number, lon: number, radiusM: number): Box {
  const dLat = radiusM / 111_200, dLon = dLat / Math.cos((lat * Math.PI) / 180);
  return { w: lon - dLon, e: lon + dLon, s: lat - dLat, n: lat + dLat };
}
async function searchNotices(a: { box?: Box; start?: string; end?: string; types?: string[]; minHa?: number; maxHa?: number; includeArchive: boolean; maxRows: number }) {
  const cql: string[] = [];
  if (a.box) cql.push(`BBOX(shape,${a.box.w},${a.box.s},${a.box.e},${a.box.n},'EPSG:4326')`);
  if (a.start) cql.push(`otsus_kinnitatud_kp >= '${a.start}T00:00:00Z'`);
  if (a.end) cql.push(`otsus_kinnitatud_kp <= '${a.end}T23:59:59Z'`);
  if (a.types?.length) cql.push(`too_kood IN (${a.types.map((t) => `'${t.replace(/[^A-Za-z0-9]/g, '')}'`).join(',')})`);
  if (a.minHa != null) cql.push(`pindala >= ${a.minHa}`);
  if (a.maxHa != null) cql.push(`pindala <= ${a.maxHa}`);
  const filter = cql.join(' AND ');
  const layers = a.includeArchive ? ['teatis', 'teatis_arhiiv'] : ['teatis'];
  const rows: any[] = []; let truncated = false; const failed: string[] = [];
  await Promise.all(layers.map(async (l) => {
    try {
      const j = await wfs('metsaregister', { typeNames: `metsaregister:${l}`, count: String(a.maxRows), CQL_FILTER: filter, propertyName: 'shape,teatise_nr,pindala,too_kood,otsus,otsus_kinnitatud_kp,eraldise_nr,katastri_nr,kinnistu_nimetus,metskond' + (l === 'teatis' ? ',kehtiv_kuni' : '') });
      if ((j.features?.length ?? 0) >= a.maxRows) truncated = true;
      for (const f of j.features ?? []) rows.push({ f, layer: l });
    } catch { failed.push(l); }
  }));
  // one stand can appear in both layers and in several archive versions: keep one per notice+stand
  const stands = new Map<string, any>();
  for (const { f, layer } of rows) {
    const p = f.properties; if (!f.geometry) continue;
    const k = `${p.teatise_nr}|${p.katastri_nr}|${p.eraldise_nr}`;
    if (!stands.has(k) || layer === 'teatis') stands.set(k, { f, layer });
  }
  const byNotice = new Map<string, any>();
  for (const { f, layer } of stands.values()) {
    const p = f.properties; const id = String(p.teatise_nr);
    const [lon, lat] = centroid(f).geometry.coordinates as [number, number];
    const g = byNotice.get(id) ?? { id, approved: String(p.otsus_kinnitatud_kp ?? '').slice(0, 10), valid_until: String(p.kehtiv_kuni ?? '').slice(0, 10), types: new Set<string>(), decision: p.otsus, owner: p.kinnistu_nimetus || p.metskond || null, area_ha: 0, stands: 0, sumLat: 0, sumLon: 0, layer };
    g.area_ha += Number(p.pindala ?? 0); g.stands += 1; g.sumLat += lat; g.sumLon += lon; if (p.too_kood) g.types.add(p.too_kood);
    byNotice.set(id, g);
  }
  const out = [...byNotice.values()].map((g) => ({
    id: g.id, approved: g.approved, valid_until: g.valid_until, types: [...g.types].join('+'), area_ha: +g.area_ha.toFixed(1), stands: g.stands,
    owner: g.owner, decision: g.decision, register: g.layer === 'teatis' ? 'valid' : 'archive',
    centre: { lat: +(g.sumLat / g.stands).toFixed(5), lon: +(g.sumLon / g.stands).toFixed(5) },
  }));
  return { out, truncated, failed, standsSeen: stands.size };
}

async function zonesInBox(b: Box) {
  const bbox = `${b.w},${b.s},${b.e},${b.n},EPSG:4326`;
  const feats: any[] = [];
  await Promise.all(ZONE_LAYERS.map(async ([layerId, typeName]) => {
    try {
      const j = await wfs('eelis', { typeNames: typeName, bbox, count: '500' });
      for (const f of j.features ?? []) feats.push({ ...f, properties: { name: String(f.properties.nimi ?? f.properties.name ?? layerId), layerId, category: '', source: '' } });
    } catch { /* skipped; the scan reports which layers were used */ }
  }));
  return feats.filter((f) => f.geometry && /Polygon/.test(f.geometry.type));
}
// ---- designated areas by name ("Reiu hüvitusala", "Luitemaa"): OpenStreetMap does not know most of them
const GENERIC_WORDS = /(?<![\p{L}\p{N}])(grouse|capercaillie|compensation|protected|nature|reserve|conservation|birds?|natura|2000|area|zone|site|landscape|park|bog|mire|forest|the|of|hüvitusala|looduskaitseala|kaitseala|maastikukaitseala|linnuala|loodusala|hoiuala|raba|soo|rahvuspark)(?![\p{L}\p{N}])/giu;
type NamedArea = { name: string; kind: string; area_ha: number; box: Box; feature: any };
async function findAreas(query: string): Promise<NamedArea[]> {
  const core = query.replace(GENERIC_WORDS, ' ').replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (core.length < 3) return [];
  return cached(`areas|${core.toLowerCase()}`, 24 * 3600_000, async () => {
    const out: NamedArea[] = [];
    await Promise.all(ZONE_LAYERS.map(async ([layerId, typeName]) => {
      try {
        const j = await wfs('eelis', { typeNames: typeName, count: '10', CQL_FILTER: `nimi ILIKE '%${core.replace(/'/g, "''")}%'` });
        for (const f of j.features ?? []) {
          if (!f.geometry || !/Polygon/.test(f.geometry.type)) continue;
          const [w, s, e, n] = turfBbox(f);
          out.push({ name: String(f.properties?.nimi ?? core), kind: LAYER_LABEL[layerId] ?? layerId, area_ha: Math.round(turfArea(f) / 10_000), box: { w, s, e, n }, feature: f });
        }
      } catch { /* layer unavailable: the others still answer */ }
    }));
    // a name that starts with the query first ("Reiu hüvitusala" before "Reiu-Raeküla hüvitusala"), then smaller areas
    const q = core.toLowerCase();
    const score = (a: NamedArea) => (a.name.toLowerCase().startsWith(q + ' ') ? 0 : a.name.toLowerCase().startsWith(q) ? 1 : 2);
    return out.sort((a, b) => score(a) - score(b) || a.area_ha - b.area_ha);
  });
}
/** Pick the area the user most likely means: the kind they named (e.g. "compensation") if any, else the best name match. */
function pickArea(query: string, areas: NamedArea[]): NamedArea | undefined {
  const lq = query.toLowerCase();
  // keys are LAYER_LABEL values, so they match NamedArea.kind
  const kindHint = Object.entries({ [LAYER_LABEL.compensation]: /compensation|grouse|hüvitusala/, [LAYER_LABEL.protected]: /protected|reserve|looduskaitseala|kaitseala/, [LAYER_LABEL.birds]: /bird|linnuala/, [LAYER_LABEL.natura]: /natura|loodusala/, [LAYER_LABEL.hoiuala]: /conservation|hoiuala/, [LAYER_LABEL.peatlands]: /\bbog\b|mire|raba|\bsoo\b/ }).find(([, re]) => re.test(lq))?.[0];
  return (kindHint && areas.find((a) => a.kind === kindHint)) || areas[0];
}
const insideArea = (a: NamedArea, lat: number, lon: number) => { try { return booleanPointInPolygon(point([lon, lat]), a.feature); } catch { return false; } };
/** Where to search: a designated area (by its boundary), a place (OpenStreetMap) or a point. Box capped at 25 km across. */
async function resolveWhere(a: { area_name?: string; place_name?: string; lat?: number; lon?: number; radius_m: number }):
  Promise<{ error: string } | { box?: Box; where: string; notes: string[]; area?: NamedArea }> {
  let box: Box | undefined, where = '', area: NamedArea | undefined; const notes: string[] = [];
  if (a.area_name) {
    const areas = await findAreas(a.area_name);
    area = pickArea(a.area_name, areas);
    if (!area) return { error: `No designated area matching "${a.area_name}". Try find_protected_area with the main word of the name.` };
    box = area.box; where = `${area.name} (${area.kind}, ${area.area_ha} ha), inside its boundary`;
    const others = areas.filter((x) => x !== area).slice(0, 4).map((x) => `${x.name} (${x.kind})`);
    if (others.length) notes.push(`Other areas with a similar name: ${others.join(' | ')}.`);
  } else if (a.place_name) {
    const pb = await placeBox(a.place_name);
    if (!pb) return { error: `No place "${a.place_name}" found in Estonia. If it is a protected or compensation area, use area_name; otherwise give lat/lon.` };
    box = pb.box; where = pb.name;
    if (pb.alternatives.length) notes.push(`Place name is ambiguous. Used the first match; others: ${pb.alternatives.join(' | ')}. Use lat/lon to be sure.`);
  } else if (a.lat != null && a.lon != null) { box = pointBox(a.lat, a.lon, a.radius_m); where = `${a.lat},${a.lon} r=${a.radius_m} m`; }
  if (box) { // keep the query bounded
    const cLat = (box.s + box.n) / 2, cLon = (box.w + box.e) / 2, hLat = Math.min((box.n - box.s) / 2, 0.113), hLon = Math.min((box.e - box.w) / 2, 0.113 / Math.cos((cLat * Math.PI) / 180));
    if (hLat < (box.n - box.s) / 2 - 1e-9 || hLon < (box.e - box.w) / 2 - 1e-9) notes.push('Larger than 25 km: only the central part was searched. Use lat/lon for other parts.');
    box = { w: cLon - hLon, e: cLon + hLon, s: cLat - hLat, n: cLat + hLat };
  }
  return { box, where, notes, area };
}

/** The look-first rank, shaped for answers. Same formula as the map's rank card and the stored scores. */
const rankOut = (t: { rank: number; parts: { label: string; points: number; why: string }[]; notMeasured: string[] }) => ({
  rank: +t.rank.toFixed(1), why: t.parts.map((p) => `${p.label} (+${p.points}): ${p.why}`), not_measured: t.notMeasured,
  meaning: 'Order for a work list: higher = look first. Not a risk measure and not a finding that the notice is unlawful. Point values are untuned first guesses (calibrated on 20 known notices from 3 disputes + 48 random notices).',
});

function spansNesting(approved: string, validUntil: string) {
  const a = Date.parse(approved), v = Date.parse(validUntil); if (!Number.isFinite(a) || !Number.isFinite(v)) return null;
  for (let y = new Date(a).getUTCFullYear(); y <= new Date(v).getUTCFullYear(); y++) if (a <= Date.UTC(y, 6, 15) && v >= Date.UTC(y, 3, 15)) return true;
  return false;
}
const LAYER_LABEL: Record<string, string> = { birds: 'bird area', peatlands: 'peatland', vep: 'old-forest/key habitat (VEP)', natura: 'Natura 2000', protected: 'protected area', hoiuala: 'conservation zone', compensation: 'compensation area' };

const BLIND_SPOTS = [
  'Protected-species layers are not public (HTTP 401): capercaillie permanent habitat (piiratud:kr_pysielupaik), lekking sites (piiratud:metsisemang), raptor nests. A clean result here does not mean no such species.',
  'Actual nest positions are not public. The nesting-peace matrix is a modelled colour per stand, today\'s snapshot, not the state at approval.',
  'Whether RMK or the owner consulted local people is not in any dataset.',
  'Whether a notice was stopped, annulled or challenged in court after approval is not in the notice layers.',
  'Notice approval is not felling: a notice may be partly cut, uncut or re-filed. Satellite tree-cover is not part of this MCP build.',
  'Concentration of approvals inside a designated area only works where the area fits the loaded window; large areas are reported as too large, not as zero.',
  'Percentiles compare against a 63-notice sample, a rough yardstick. The "Dense approvals" thresholds come from one case (Reiu) and are not validated.',
  'The scores are screening aids for prioritising a human look. They are not legal findings and not proof of harm or of lawfulness.',
];

const stored = storedPool(); // null without DATABASE_URL: the stored-copy tools are then not offered

function buildServer() {
  const s = new McpServer({ name: 'cumulus-forest-screening', version: '0.1.0' });

  s.registerTool('geocode_place', {
    description: 'Turn an Estonian place name or address into coordinates (OpenStreetMap Nominatim). Use before permits_near when the user names a place.',
    inputSchema: { query: z.string().min(2).max(120) },
  }, async ({ query }) => {
    const r = await cached(`geo|${query}`, 24 * 3600_000, async () => {
      const q = new URLSearchParams({ q: query, format: 'jsonv2', countrycodes: 'ee', limit: '3' });
      const res = await realFetch(`https://nominatim.openstreetmap.org/search?${q}`, { headers: { 'User-Agent': UA } });
      return ((await res.json()) as any[]).map((x) => ({ name: x.display_name, lat: +x.lat, lon: +x.lon }));
    });
    return text(r.length ? r : 'No match in Estonia. Ask the user for a more specific place.');
  });

  s.registerTool('get_permit', {
    description: 'Facts for one felling notice (metsateatis) by notice number: type, area, dates, applicant, location. Not a score.',
    inputSchema: { permit_id: z.string().regex(/^[0-9A-Za-z_-]{4,30}$/) },
  }, async ({ permit_id }) => {
    const f = await cached(`permit|${permit_id}`, 3600_000, () => loadPermit(permit_id));
    if (!f) return text(`No notice ${permit_id} found in the valid or archived register.`);
    const [lon, lat] = centroid(f).geometry.coordinates;
    const { reason, ...p } = f.properties;
    return text({ ...p, centre: { lat: +lat.toFixed(5), lon: +lon.toFixed(5) }, map: osm(lat, lon), open_in_platform: platform(String(p.id ?? permit_id)), decision_text_excerpt: reason?.slice(0, 400), licence: LICENCE });
  });

  s.registerTool('assess_permit', {
    description: 'Cumulus screening of one felling notice: accumulated cutting pressure within a radius (tier + percentile vs national sample), sensitivity from nesting peace, water, roads and designated areas, facts, blind spots and a suggested next step. Deterministic; same scoring as the Cumulus map. Takes about 4 s the first time, instant when repeated within an hour.',
    inputSchema: { permit_id: z.string().regex(/^[0-9A-Za-z_-]{4,30}$/), radius_km: z.number().min(1).max(5).default(3), window_years: z.number().int().min(1).max(20).default(10) },
  }, async ({ permit_id, radius_km, window_years }) => {
    const r = await assessPermit(permit_id, radius_km, window_years);
    if (!r) return text(`No notice ${permit_id} found.`);
    const { a, focus, lat, lon } = r;
    return text({
      permit: { id: focus.properties.id, type: focus.properties.type, area: focus.properties.area, approved: focus.properties.approvedAt, valid_until: focus.properties.validUntil, centre: { lat: +lat.toFixed(5), lon: +lon.toFixed(5) }, map: osm(lat, lon), open_in_platform: platform(String(focus.properties.id)) },
      settings: { radius_km, window_years },
      pressure_tier: a.pressure, pressure_percentile: a.pressurePercentile, pressure_score: Math.round(r.impact.score), basis: a.pressureBasis,
      sensitivity: a.sensitivity, sensitivity_reasons: a.sensitivityReasons,
      look_first_rank: rankOut(r.triage),
      facts: a.facts.map((f) => f.text), gaps: a.gaps, suggested_action: a.action, days_left_to_dispute: a.daysLeftToDispute,
      load_problems: { failed: r.pressure.failed, truncated: r.pressure.truncated, not_measured: r.triage.notMeasured },
      note: 'Satellite tree-cover check is not included in this MCP build (notice-record basis only). Not legal advice.', licence: LICENCE,
    });
  });

  s.registerTool('permits_near', {
    description: 'List felling notices near a point (lat/lon), newest first, with distance, type, area and approval date. Use after geocode_place. Max 50 rows.',
    inputSchema: { lat: z.number().min(57.4).max(59.8), lon: z.number().min(21.7).max(28.3), radius_km: z.number().min(0.2).max(5).default(2), since_year: z.number().int().min(2000).max(2030).default(2020), limit: z.number().int().min(1).max(50).default(15) },
  }, async ({ lat, lon, radius_km, since_year, limit }) => {
    const p = await cached(`near|${lat.toFixed(3)}|${lon.toFixed(3)}|${radius_km}`, 3600_000, () => fetchPressureNear(lon, lat, radius_km, new AbortController().signal));
    const rows = p.items.filter((i) => i.source === 'permit' && (i.year ?? 0) >= since_year)
      .map((i) => {
        const dLat = (i.lat - lat) * 111.2, dLon = (i.lon - lon) * 111.2 * Math.cos((lat * Math.PI) / 180);
        return { id: i.id, date: i.date, code: i.code, label: i.label, area_ha: +i.areaHa.toFixed(1), approx_km: +Math.hypot(dLat, dLon).toFixed(2) };
      })
      .filter((r) => r.approx_km <= radius_km + 0.5)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return text({ total_matching: rows.length, shown: Math.min(rows.length, limit), rows: rows.slice(0, limit), load_problems: p.failed, licence: LICENCE });
  });

  s.registerTool('find_protected_area', {
    description: 'Find Estonian designated areas by name: compensation areas (hüvitusala), protected areas, bird areas, Natura 2000 sites, conservation zones and peatlands (EELIS). OpenStreetMap does not know most of these, so use this when the user names one ("Reiu compensation area", "Luitemaa"). Pass the name you get as area_name to search_notices_by_criteria or scan_recent_notices to search inside the area itself.',
    inputSchema: { name: z.string().min(3).max(120) },
  }, async ({ name }) => {
    const areas = await findAreas(name);
    if (!areas.length) return text(`No designated area matching "${name}". Try the main word of the name, e.g. "Reiu" or "Luitemaa".`);
    return text({
      matches: areas.slice(0, 10).map((x) => { const [lon, lat] = centroid(x.feature).geometry.coordinates; return { name: x.name, kind: x.kind, area_ha: x.area_ha, centre: { lat: +lat.toFixed(5), lon: +lon.toFixed(5) }, map: osm(lat, lon) }; }),
      best_guess: pickArea(name, areas)?.name, licence: LICENCE,
    });
  });

  s.registerTool('search_notices_by_criteria', {
    description: 'Find felling notices (valid and archived) by place, designated area, location, approval date, felling type and area. Use it to turn a news story or court document ("Ikla, November 2020", "clear-felling in the Reiu compensation area, January 2024") into candidate notice numbers, which the user must then check against the source. Give area_name (a protected/compensation/bird area, searched inside its boundary) OR place_name (village, parish) OR lat/lon with radius_m, plus at least a date range or a felling type. Felling types: LR clear-felling, HR thinning, AR shelterwood, UR renewal. Returns one row per notice, grouped from stands, largest first. Candidates only: nothing here proves a notice is the one in the story.',
    inputSchema: {
      area_name: z.string().min(3).max(120).optional().describe('Designated area (compensation, protected, bird, Natura 2000 area); only notices inside its boundary'),
      place_name: z.string().min(2).max(120).optional().describe('Village or parish; resolved with OpenStreetMap, box capped at 25 km across'),
      lat: z.number().min(57.4).max(59.8).optional(), lon: z.number().min(21.7).max(28.3).optional(),
      radius_m: z.number().min(100).max(12000).default(1000).describe('Used with lat/lon'),
      date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Approval date from, YYYY-MM-DD'),
      date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Approval date to, YYYY-MM-DD'),
      felling_types: z.array(z.string().max(4)).max(6).optional(),
      min_area_ha: z.number().min(0).optional().describe('Per stand (eraldis), not per notice'), max_area_ha: z.number().min(0).optional().describe('Per stand (eraldis), not per notice'),
      include_archive: z.boolean().default(true),
      sort: z.enum(['area', 'date']).default('area').describe('area = largest first, date = newest first'),
      limit: z.number().int().min(1).max(100).default(30),
    },
  }, async (a) => {
    const w = await resolveWhere(a);
    if ('error' in w) return text(w.error);
    const { box, where, notes, area } = w;
    if (!box && !a.date_from && !a.date_to) return text('Too broad. Give a place or coordinates, or at least a date range.');
    if (!box && !a.felling_types?.length && !(a.date_from && a.date_to)) return text('Without a place, give both date_from and date_to or a felling type.');
    const key = JSON.stringify([box, a.date_from, a.date_to, a.felling_types, a.min_area_ha, a.max_area_ha, a.include_archive]);
    const r = await cached(`search|${key}`, 1800_000, () => searchNotices({ box, start: a.date_from, end: a.date_to, types: a.felling_types, minHa: a.min_area_ha, maxHa: a.max_area_ha, includeArchive: a.include_archive, maxRows: 2000 }));
    const kept = area ? r.out.filter((x) => insideArea(area, x.centre.lat, x.centre.lon)) : r.out;
    const sorted = [...kept].sort((x, y) => a.sort === 'date' ? y.approved.localeCompare(x.approved) : y.area_ha - x.area_ha);
    return text({
      searched: { where, box, date_from: a.date_from, date_to: a.date_to, felling_types: a.felling_types },
      notices_found: sorted.length, shown: Math.min(sorted.length, a.limit),
      rows: sorted.slice(0, a.limit).map((x) => ({ ...x, map: osm(x.centre.lat, x.centre.lon), open_in_platform: platform(x.id) })),
      warnings: [...notes, r.truncated ? 'Result hit the 2000-stand cap: narrow the dates, area or place.' : null, r.failed.length ? `Layer failed: ${r.failed.join(', ')}` : null, 'Candidates only. Confirm against the news or court document before treating one as the case.'].filter(Boolean),
      licence: LICENCE,
    });
  });

  s.registerTool('scan_recent_notices', {
    description: 'Proactive screening: find newly approved felling notices in an area that deserve a human look, ranked. Stage 1 (fast) takes every notice approved in the last N days inside a designated area, place or radius, marks those inside protected, Natura, bird, old-forest or compensation areas, and ranks by that plus clear-felling and size. Stage 2 runs the full Cumulus assessment on the top few and adds the look-first rank (the same rank as the map\'s rank card). Returns a short ranked list with reasons and the days left to dispute. Screening only: a high rank means "look at this first", never "this permit is unlawful". Takes about 3-20 s.',
    inputSchema: {
      area_name: z.string().min(3).max(120).optional().describe('Designated area (compensation, protected, bird, Natura 2000 area); only notices inside its boundary'),
      place_name: z.string().min(2).max(120).optional().describe('Village or parish (a rural parish gives more notices than a town)'),
      lat: z.number().min(57.4).max(59.8).optional(), lon: z.number().min(21.7).max(28.3).optional(),
      radius_m: z.number().min(500).max(12000).default(8000),
      days: z.number().int().min(1).max(180).default(30).describe('Notices approved in the last N days'),
      deep_assess: z.number().int().min(0).max(8).default(4).describe('How many top-ranked notices get the full assessment'),
      felling_types: z.array(z.string().max(4)).max(6).optional(),
    },
  }, async (a) => {
    const w = await resolveWhere(a);
    if ('error' in w) return text(w.error);
    const { box, where, notes, area } = w;
    if (!box) return text('Give an area_name, place_name or lat/lon so the scan has an area.');
    const end = new Date(), start = new Date(end.getTime() - a.days * 86400_000);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const [found, zones] = await Promise.all([
      searchNotices({ box, start: iso(start), end: iso(end), types: a.felling_types, includeArchive: false, maxRows: 2000 }),
      cached(`zbox|${JSON.stringify(box)}`, 3600_000, () => zonesInBox(box!)),
    ]);
    // stage 1: cheap flags
    const ranked = (area ? found.out.filter((n) => insideArea(area, n.centre.lat, n.centre.lon)) : found.out).map((n) => {
      const pt = point([n.centre.lon, n.centre.lat]);
      const inside = new Map<string, string>();
      for (const z of zones) if (!inside.has(z.properties.layerId) && booleanPointInPolygon(pt, z)) inside.set(z.properties.layerId, z.properties.name);
      const clear = /LR/.test(n.types);
      const days_left = Math.max(0, Math.round((Date.parse(n.approved) + 30 * 86400_000 - Date.now()) / 86400_000));
      const score = inside.size * 3 + (clear ? 2 : 0) + Math.min(n.area_ha, 20) / 10 + ([...inside.keys()].some((k) => k === 'birds' || k === 'vep') ? 2 : 0);
      return { ...n, inside: [...inside].map(([k, nm]) => `${LAYER_LABEL[k] ?? k}: ${nm}`), clear_felling: clear, score: +score.toFixed(1), days_left_to_dispute: days_left };
    }).sort((x, y) => y.score - x.score || y.area_ha - x.area_ha);
    // stage 2: full assessment of the top few, 3 at a time
    const top = ranked.slice(0, a.deep_assess); const deep = new Map<string, any>();
    for (let i = 0; i < top.length; i += 3) await Promise.all(top.slice(i, i + 3).map(async (n) => {
      try { const r = await assessPermit(n.id, 3, 10); if (r) deep.set(n.id, { decision_text: (() => { const c = findNestingCondition(r.focus.properties.reason ?? ''); return c ? `${c.kind}: ${c.text.slice(0, 160)}` : 'no nesting-season condition found in the decision text'; })(), spans_nesting_season: spansNesting(n.approved, n.valid_until), pressure_tier: r.a.pressure, pressure_percentile: r.a.pressurePercentile, sensitivity: r.a.sensitivity, why: r.a.sensitivityReasons.slice(0, 3), look_first_rank: rankOut(r.triage), suggested_action: r.a.action, gaps: r.a.gaps.slice(0, 3) }); } catch { deep.set(n.id, { error: 'assessment failed' }); }
    }));
    const withFlags = ranked.filter((n) => n.inside.length).length;
    // fully assessed notices first, by the look-first rank (the map's rank); the rest keep the quick stage-1 order
    const lookFirst = (id: string) => deep.get(id)?.look_first_rank?.rank ?? -1;
    // ties: a notice still open to dispute before one whose (assumed) window has closed
    const ordered = [...ranked.slice(0, top.length)].sort((x, y) => lookFirst(y.id) - lookFirst(x.id) || y.days_left_to_dispute - x.days_left_to_dispute).concat(ranked.slice(top.length));
    return text({
      scanned: { where, days: a.days, from: iso(start), to: iso(end), box },
      notices_in_window: ranked.length, inside_designated_areas: withFlags, zone_polygons_used: zones.length,
      ranked: ordered.slice(0, 15).map((n) => ({ id: n.id, approved: n.approved, types: n.types, area_ha: n.area_ha, stands: n.stands, owner: n.owner, inside: n.inside, quick_score: n.score, days_left_to_dispute: n.days_left_to_dispute, map: osm(n.centre.lat, n.centre.lon), open_in_platform: platform(n.id), full_assessment: deep.get(n.id) ?? null })),
      how_ranked: `Stage 1 quick_score = 3 per designated-area overlap + 2 for clear-felling + 2 for bird area or old-forest overlap + size (max 2); the top ${top.length} then get the full assessment and are listed by look_first_rank, the same rank as the map's rank card. Both are a work-list order, not a risk measure.`,
      warnings: [...notes, found.truncated ? 'Notice cap hit: narrow the area or days.' : null, found.failed.length ? `Layer failed: ${found.failed.join(', ')}` : null, 'Dispute window assumed 30 days from approval: check the real deadline in the decision.'].filter(Boolean),
      read_blind_spots_resource: 'forestry://meta/blind-spots', licence: LICENCE,
    });
  });

  if (stored) registerStoredTools(s as any, stored);

  s.registerResource('blind-spots', 'forestry://meta/blind-spots', { title: 'What this screening cannot see', description: 'Read before writing any conclusion. List of data gaps and limits that every answer should carry.', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, text: '# What this screening cannot see\n\n' + BLIND_SPOTS.map((b) => `- ${b}`).join('\n') + '\n' }] }));

  return s;
}


const app = express();
app.set('trust proxy', true); // Fly terminates TLS in front of us
app.use(express.json({ limit: '100kb' }));

// Public URL: a small per-IP limit so one client cannot hammer the public GeoServer through us.
const RATE_PER_MIN = Number(process.env.RATE_PER_MIN ?? 60);
const hits = new Map<string, { n: number; reset: number }>();
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.reset < t) hits.delete(k); }, 60_000).unref();
// Many addresses together, and one address over a day: caps on load, egress and database use, since Fly has no spending cap.
const GLOBAL_PER_MIN = Number(process.env.GLOBAL_PER_MIN ?? 300);
const RATE_PER_DAY = Number(process.env.RATE_PER_DAY ?? 1500);
const allHits = { n: 0, reset: 0 };
const daily = new Map<string, { n: number; reset: number }>();
setInterval(() => { const t = Date.now(); for (const [k, v] of daily) if (v.reset < t) daily.delete(k); }, 3_600_000).unref();
function count(m: Map<string, { n: number; reset: number }>, ip: string, ms: number): number {
  const t = Date.now(); const h = m.get(ip);
  if (!h || h.reset < t) { m.set(ip, { n: 1, reset: t + ms }); return 1; }
  return ++h.n;
}
function limited(ip: string): boolean {
  const t = Date.now();
  if (allHits.reset < t) { allHits.n = 0; allHits.reset = t + 60_000; }
  if (++allHits.n > GLOBAL_PER_MIN) return true;
  return count(hits, ip, 60_000) > RATE_PER_MIN || count(daily, ip, 86_400_000) > RATE_PER_DAY;
}
// stateless: a fresh server + transport per request, nothing kept between calls
app.post('/mcp', async (req, res) => {
  if (limited(req.get('fly-client-ip') ?? req.ip ?? 'unknown')) return void res.status(429).set('Retry-After', '60').json({ jsonrpc: '2.0', error: { code: -32029, message: 'Too many requests: wait a minute and try again.' }, id: null });
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  try { await server.connect(transport); await transport.handleRequest(req, res, req.body); }
  catch (e) { if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null }); }
});
app.get('/mcp', (_q, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed (stateless server)' }, id: null }));
app.get('/healthz', (_q, res) => res.send('ok'));
const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Cumulus MCP on :${port}/mcp`));
