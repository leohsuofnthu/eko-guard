import { area, bboxClip, booleanIntersects, intersect } from '@turf/turf';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';

import {
  DATE_WINDOWS,
  PERMIT_CAP,
  REGION_PRESETS,
  type AuditQuery,
  type DateWindowId,
  type RegionId,
} from '../config/regions';
import {
  HABITAT_LAYER_BY_ID,
  HABITAT_LAYER_IDS,
  habitatLayerLabels,
} from '../config/habitatLayers';
import {
  WORK_TYPE_LABELS,
  permitMatchesWorkCodeFilter,
  type WorkCodeFilterId,
} from '../config/fellingTypes';
import type {
  Alert,
  ApiSourceStatus,
  HabitatLayerId,
  PermitCollection,
  PermitCoverage,
  PermitFeature,
  PermitProperties,
  ProtectedZoneCollection,
  ProtectedZoneFeature,
  ProtectedZoneProperties,
  SpatialAuditResult,
} from '../types';
import { quickHarmScore } from './heatClusters';
import { buildTimeline, inferOwnership } from './riskScorecard';

function eelisUrl(regionId: RegionId, typeName: string): string {
  const r = REGION_PRESETS[regionId];
  return (
    `/api/eelis/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=${typeName}` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${r.habitatLimit}&bbox=${r.bbox}`
  );
}

const METS_FEATURES = '/api/metsaregister/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=metsaregister:teatis';

/**
 * CQL for the notices to load: inside the region box and, for a time window, approved on or after the cut-off day.
 * The date is part of the request, so a 7-day window really is 7 days even when the newest notices are thousands.
 * (The `bbox` parameter cannot be combined with `cql_filter`, hence BBOX() inside the filter.)
 */
export function permitFilter(regionId: RegionId, dateWindowId: DateWindowId, now: number = Date.now()): string {
  const [w, s, e, n] = REGION_PRESETS[regionId].bbox.split(',');
  const box = `BBOX(shape,${w},${s},${e},${n},'EPSG:4326')`;
  const days = DATE_WINDOWS.find((d) => d.id === dateWindowId)?.days;
  if (!days) return box;
  const since = new Date(now - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return `${box} AND otsus_kinnitatud_kp >= '${since}'`;
}

/** Fields the map reads from each listed notice. Leaving out otsuse_pohjendus (a letter per notice) cuts the download to about a quarter. */
const LIST_FIELDS = 'shape,teatise_nr,kinnistu_nimetus,metskond,katastri_nr,eraldise_nr,pindala,too_kood,raiutav_maht,otsus,otsus_kinnitatud_kp,kehtiv_kuni';

/** The newest PERMIT_CAP notices in the window. otsuse_pohjendus is not asked for here; fetchPermitDecisionReason loads it later. */
export function permitsUrl(regionId: RegionId, dateWindowId: DateWindowId, now?: number): string {
  return (
    `${METS_FEATURES}&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${PERMIT_CAP}&sortBy=otsus_kinnitatud_kp+D` +
    `&propertyName=${LIST_FIELDS}` +
    `&cql_filter=${encodeURIComponent(permitFilter(regionId, dateWindowId, now))}`
  );
}

/** How many notices the window holds in all (a count only, no features). */
export function permitsHitsUrl(regionId: RegionId, dateWindowId: DateWindowId, now?: number): string {
  return `${METS_FEATURES}&resultType=hits&cql_filter=${encodeURIComponent(permitFilter(regionId, dateWindowId, now))}`;
}

/** The total behind the cap, or null when the server does not answer; the map still works without it. */
async function fetchPermitTotal(regionId: RegionId, dateWindowId: DateWindowId): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(permitsHitsUrl(regionId, dateWindowId), { signal: controller.signal });
    if (!response.ok) return null;
    const match = /numberMatched="(\d+)"/.exec(await response.text());
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isPolygonLike(geometry: Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon';
}

/** The national permit query sorts ~150k notices server-side and can take 10+ s. */
const FETCH_TIMEOUT_MS = 45_000;

async function fetchGeoJSON(url: string): Promise<FeatureCollection> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    const text = await response.text();

    if (text.includes('ServiceException') || text.trimStart().startsWith('<')) {
      throw new Error(`WFS error response: ${text.slice(0, 200)}`);
    }

    if (!contentType.includes('json') && !text.trimStart().startsWith('{')) {
      throw new Error('Unexpected non-JSON WFS response');
    }

    const data = JSON.parse(text) as FeatureCollection;
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      throw new Error('Invalid GeoJSON FeatureCollection');
    }
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`WFS timeout after ${FETCH_TIMEOUT_MS / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeProtectedZones(
  raw: FeatureCollection,
  layerId: HabitatLayerId,
): ProtectedZoneCollection {
  const meta = HABITAT_LAYER_BY_ID[layerId];
  const features: ProtectedZoneFeature[] = raw.features
    .filter((f) => isPolygonLike(f.geometry))
    .map((f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const props: ProtectedZoneProperties = {
        name: String(p.nimi ?? p.name ?? meta.defaultName),
        category: meta.category,
        source: meta.source,
        code: p.rah_kood
          ? String(p.rah_kood)
          : p.kr_kood
            ? String(p.kr_kood)
            : undefined,
        layerId,
      };
      return {
        type: 'Feature' as const,
        id: f.id,
        geometry: f.geometry as ProtectedZoneFeature['geometry'],
        properties: props,
      };
    });

  return { type: 'FeatureCollection', features };
}

function formatDate(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function approvalTimestamp(props: Record<string, unknown> | null | undefined): number {
  const raw = props?.otsus_kinnitatud_kp;
  if (raw == null || raw === '') return 0;
  const t = new Date(String(raw)).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function normalizePermits(raw: FeatureCollection): PermitCollection {
  const sorted = [...raw.features].sort(
    (a, b) =>
      approvalTimestamp(b.properties as Record<string, unknown>) -
      approvalTimestamp(a.properties as Record<string, unknown>),
  );

  const features: PermitFeature[] = sorted
    .filter((f) => isPolygonLike(f.geometry))
    .map((f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const workCode = String(p.too_kood ?? '');
      const reasonRaw = p.otsuse_pohjendus;
      const reason =
        typeof reasonRaw === 'string' && reasonRaw.trim()
          ? reasonRaw.trim()
          : undefined;

      const applicant =
        (p.kinnistu_nimetus as string) ||
        (p.metskond as string) ||
        (p.katastri_nr ? `Cadastral ${p.katastri_nr}` : 'Unknown applicant');
      const validUntilRaw = p.kehtiv_kuni;
      const validUntilMs = (() => {
        if (validUntilRaw == null || validUntilRaw === '') return undefined;
        const t = new Date(String(validUntilRaw)).getTime();
        return Number.isNaN(t) ? undefined : t;
      })();

      const props: PermitProperties = {
        id: String(p.teatise_nr ?? p.sys_id ?? f.id ?? 'UNKNOWN'),
        status: 'safe',
        type:
          workCode in WORK_TYPE_LABELS
            ? WORK_TYPE_LABELS[workCode as keyof typeof WORK_TYPE_LABELS]
            : workCode || 'Unknown felling type',
        workCode: workCode || undefined,
        area: p.pindala != null ? `${p.pindala} ha` : 'n/a',
        applicant,
        // The register fills `metskond` (an RMK region such as "Tartumaa") only for state-forest notices.
        ownership: p.metskond
          ? 'state'
          : inferOwnership(
              [applicant, String(p.omanik ?? '')]
                .filter(Boolean)
                .join(' '),
            ),
        cadastralNr: p.katastri_nr ? String(p.katastri_nr) : undefined,
        decision: p.otsus ? String(p.otsus) : undefined,
        reason,
        volumeM3:
          typeof p.raiutav_maht === 'number'
            ? p.raiutav_maht
            : p.raiutav_maht != null
              ? Number(p.raiutav_maht)
              : undefined,
        approvedAt: formatDate(p.otsus_kinnitatud_kp),
        approvedAtMs: approvalTimestamp(p) || undefined,
        validUntil: formatDate(p.kehtiv_kuni),
        validUntilMs,
        compartmentNr:
          p.eraldise_nr != null ? String(p.eraldise_nr) : undefined,
      };
      return {
        type: 'Feature' as const,
        id: f.id,
        geometry: f.geometry as PermitFeature['geometry'],
        properties: props,
      };
    });

  return { type: 'FeatureCollection', features };
}

async function fetchEelisLayer(
  regionId: RegionId,
  layerId: HabitatLayerId,
): Promise<{ data: ProtectedZoneCollection; status: ApiSourceStatus }> {
  const def = HABITAT_LAYER_BY_ID[layerId];
  try {
    const raw = await fetchGeoJSON(eelisUrl(regionId, def.typeName));
    const data = normalizeProtectedZones(raw, layerId);
    console.log(`EELIS live: ${data.features.length} ${layerId} (${def.typeName})`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn(`EELIS ${layerId} fetch failed — empty layer`, error);
    return {
      data: { type: 'FeatureCollection', features: [] },
      status: 'error',
    };
  }
}

export async function fetchProtectedZones(
  regionId: RegionId,
  onLayer?: (done: number, total: number, layerId: HabitatLayerId) => void,
): Promise<{
  data: ProtectedZoneCollection;
  status: ApiSourceStatus;
}> {
  const total = HABITAT_LAYER_IDS.length;
  let done = 0;
  const results = await Promise.all(
    HABITAT_LAYER_IDS.map(async (id) => {
      const result = await fetchEelisLayer(regionId, id);
      done += 1;
      onLayer?.(done, total, id);
      return result;
    }),
  );

  const data: ProtectedZoneCollection = {
    type: 'FeatureCollection',
    features: results.flatMap((r) => r.data.features),
  };

  const status: ApiSourceStatus = results.some((r) => r.status === 'live')
    ? 'live'
    : results.some((r) => r.status === 'fallback')
      ? 'fallback'
      : 'error';

  return { data, status };
}

export interface ZonesAround {
  zones: ProtectedZoneFeature[];
  /** Layers that could not be read: "not inside" then means "not checked" for these. */
  failed: HabitatLayerId[];
}

const zonesAroundCache = new Map<string, Promise<ZonesAround>>();

/**
 * Designated areas (the same seven layers as the map) in a box around a point, for a notice outside the region or time
 * window that is loaded. One fetch per 0.1 degree cell, shared by the notices in it.
 */
export function fetchProtectedZonesAround(lon: number, lat: number): Promise<ZonesAround> {
  const cx = Math.floor(lon / 0.1);
  const cy = Math.floor(lat / 0.1);
  const key = `${cx}:${cy}`;
  let hit = zonesAroundCache.get(key);
  if (!hit) {
    const m = 0.08;
    const bbox = `${cx * 0.1 - m * 1.8},${cy * 0.1 - m},${(cx + 1) * 0.1 + m * 1.8},${(cy + 1) * 0.1 + m},EPSG:4326`;
    hit = (async () => {
      const failed: HabitatLayerId[] = [];
      const parts = await Promise.all(
        HABITAT_LAYER_IDS.map(async (id) => {
          try {
            const url =
              `/api/eelis/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=${HABITAT_LAYER_BY_ID[id].typeName}` +
              `&outputFormat=application/json&srsName=EPSG:4326&count=500&bbox=${bbox}`;
            return normalizeProtectedZones(await fetchGeoJSON(url), id).features;
          } catch (error) {
            console.warn(`Designated areas ${id} not read around ${key}`, error);
            failed.push(id);
            return [];
          }
        }),
      );
      return { zones: parts.flat(), failed };
    })();
    // A fetch that failed must not be remembered: the next notice in this cell should try again.
    hit.then((r) => r.failed.length && zonesAroundCache.delete(key));
    zonesAroundCache.set(key, hit);
    if (zonesAroundCache.size > 100) zonesAroundCache.delete(zonesAroundCache.keys().next().value as string);
  }
  return hit;
}

function filterPermitsByDateWindow(
  permits: PermitCollection,
  dateWindowId: DateWindowId,
): PermitCollection {
  const preset = DATE_WINDOWS.find((d) => d.id === dateWindowId);
  if (!preset?.days) return permits;

  const cutoff = Date.now() - preset.days * 24 * 60 * 60 * 1000;
  return {
    type: 'FeatureCollection',
    features: permits.features.filter((f) => {
      const ms = f.properties.approvedAtMs;
      // Keep undated permits so incomplete WFS rows are not silently dropped
      if (ms == null || ms === 0) return true;
      return ms >= cutoff;
    }),
  };
}

export async function fetchLoggingPermits(
  regionId: RegionId,
  dateWindowId: DateWindowId,
): Promise<{
  data: PermitCollection;
  status: ApiSourceStatus;
  /** All notices the window holds, so the panel can say when the cap cut the list; null if unknown. */
  total: number | null;
}> {
  let lastError: unknown;
  const totalPromise = fetchPermitTotal(regionId, dateWindowId);
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const data = normalizePermits(await fetchGeoJSON(permitsUrl(regionId, dateWindowId)));
      const total = await totalPromise;
      console.log(`Metsaregister live: ${data.features.length} of ${total ?? '?'} permits in the window (newest first)`);
      return { data, status: 'live', total };
    } catch (error) {
      lastError = error;
      console.warn(`Metsaregister attempt ${attempt} failed`, error);
    }
  }
  throw new Error(
    `Metsaregister (live permits) is not responding: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

/**
 * One notice by its number, from the valid register or else the archive (both asked at once). Used by deep links (?permit=...), which can
 * point at a notice that is old, archived or outside the area the map has loaded.
 */
export async function fetchPermitById(teatiseNr: string): Promise<PermitFeature | null> {
  const safe = teatiseNr.replace(/[^0-9A-Za-z_-]/g, '');
  if (!safe) return null;
  // Ask the valid register and the archive at once; prefer the valid one.
  const lookups = ['teatis', 'teatis_arhiiv'].map(async (layer) => {
    const url =
      `/api/metsaregister/ows?service=WFS&version=2.0.0&request=GetFeature` +
      `&typeNames=metsaregister:${layer}` +
      `&outputFormat=application/json&srsName=EPSG:4326&count=1` +
      `&CQL_FILTER=${encodeURIComponent(`teatise_nr='${safe}'`)}`;
    try {
      const found = normalizePermits(await fetchGeoJSON(url)).features[0];
      return found?.geometry ? found : null;
    } catch (error) {
      console.warn(`Notice ${safe} not read from ${layer}`, error);
      return null;
    }
  });
  const valid = await lookups[0];
  if (valid) return valid;
  const archived = await lookups[1];
  if (archived) return archived;
  return null;
}

/** Lazy-load decision reason text (excluded from lean list fetch). */
export async function fetchPermitDecisionReason(
  teatiseNr: string,
): Promise<string | undefined> {
  const safe = teatiseNr.replace(/'/g, "''");
  const url =
    `/api/metsaregister/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=metsaregister:teatis` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=1` +
    `&propertyName=teatise_nr,otsuse_pohjendus` +
    `&CQL_FILTER=${encodeURIComponent(`teatise_nr='${safe}'`)}`;
  try {
    const raw = await fetchGeoJSON(url);
    const p = raw.features[0]?.properties as Record<string, unknown> | undefined;
    const reasonRaw = p?.otsuse_pohjendus;
    if (typeof reasonRaw === 'string' && reasonRaw.trim()) return reasonRaw.trim();
    return undefined;
  } catch (error) {
    console.warn('Decision reason fetch failed', error);
    return undefined;
  }
}

type BBox = [number, number, number, number];
/**
 * Bounding boxes are cached per geometry: the overlap check compares every permit with every zone, and recomputing a
 * zone's box (thousands of vertices) for each pair cost about 7 of the 8 seconds a time-window switch used to freeze for.
 */
const bboxCache = new WeakMap<object, BBox | null>();

function featureBBox(feature: Feature): BBox | null {
  const g = feature.geometry;
  if (!g) return null;
  const hit = bboxCache.get(g);
  if (hit !== undefined) return hit;
  const box = computeBBox(feature);
  bboxCache.set(g, box);
  return box;
}

function computeBBox(feature: Feature): BBox | null {
  const g = feature.geometry;
  if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const rings =
    g.type === 'Polygon' ? g.coordinates : g.coordinates.flatMap((p) => p);
  for (const ring of rings) {
    for (const c of ring) {
      const x = c[0];
      const y = c[1];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return [minX, minY, maxX, maxY];
}

function bboxesOverlap(
  a: [number, number, number, number],
  b: [number, number, number, number],
): boolean {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}

/**
 * A polygon clipped to a box, with the slivers clipping leaves (rings of fewer than 4 points, polygons without a usable
 * outer ring) removed, so the intersection library accepts it. Null when nothing is left. Throws only on bad input.
 */
export function clipToBox(feature: Feature, box: BBox): Feature<Polygon | MultiPolygon> | null {
  const clipped = bboxClip(feature as Feature<Polygon | MultiPolygon>, box);
  const g = clipped.geometry as Polygon | MultiPolygon;
  const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    .map((rings) => rings.filter((r) => r.length >= 4))
    .filter((rings) => rings.length > 0 && rings[0].length >= 4);
  if (!polys.length) return null;
  const geometry: Polygon | MultiPolygon = polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys };
  return { type: 'Feature', properties: feature.properties ?? {}, geometry };
}

/**
 * The part of a zone that lies inside the permit's bounding box (slightly padded). Zones can have tens of thousands of
 * vertices; testing a permit against the whole outline cost about 10 s for one region, against the clipped piece a few
 * ms. Null when nothing of the zone is in the box. Results are cached per permit and zone.
 */
const clipCache = new WeakMap<object, WeakMap<object, Feature | null>>();
function zonePartNear(permit: Feature, zone: Feature): Feature | null {
  const pg = permit.geometry;
  const zg = zone.geometry;
  if (!pg || !zg) return zone;
  let byZone = clipCache.get(pg);
  if (!byZone) clipCache.set(pg, (byZone = new WeakMap()));
  const hit = byZone.get(zg);
  if (hit !== undefined) return hit;
  const box = featureBBox(permit);
  let part: Feature | null = zone;
  if (box) {
    const pad = 1e-6;
    try {
      part = clipToBox(zone, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad]);
    } catch {
      part = zone;
    }
  }
  byZone.set(zg, part);
  return part;
}

/** The protected or designated areas a permit really overlaps (not just near), using the same clipped test as the audit. */
export function zonesOverlapping(permit: Feature, zones: ProtectedZoneFeature[]): ProtectedZoneFeature[] {
  const box = featureBBox(permit);
  return zones.filter((z) => {
    const zb = featureBBox(z);
    if (box && zb && !bboxesOverlap(box, zb)) return false;
    const part = zonePartNear(permit, z);
    if (!part) return false;
    try {
      return booleanIntersects(permit, part);
    } catch {
      return false;
    }
  });
}

function overlapArea(permit: Feature, zone: Feature): number | null {
  const hit = intersect({
    type: 'FeatureCollection',
    features: [permit as Feature<Polygon | MultiPolygon>, zone as Feature<Polygon | MultiPolygon>],
  });
  return hit ? area(hit) : null;
}

function computeOverlapPercent(permit: Feature, fullZone: Feature): number {
  const part = zonePartNear(permit, fullZone);
  if (!part) return 0;
  try {
    if (!booleanIntersects(permit, part)) return 0;
  } catch {
    return 0;
  }
  const permitArea = area(permit);
  if (permitArea === 0) return 0;
  // Clipping can leave a ring the intersection library rejects; then measure against the whole zone (slow but right).
  let shared: number | null;
  try {
    shared = overlapArea(permit, part);
  } catch {
    try {
      shared = overlapArea(permit, fullZone);
    } catch (error) {
      console.error('Turf intersection error:', error);
      return 0;
    }
  }
  return shared == null ? 0 : Math.round((shared / permitArea) * 100);
}

function findBestConflict(
  permit: PermitFeature,
  habitats: ProtectedZoneFeature[],
): {
  overlapPercent: number;
  zoneName?: string;
  conflictLayers: HabitatLayerId[];
} {
  const permitBox = featureBBox(permit);
  const layers = new Set<HabitatLayerId>();
  const hits: ProtectedZoneFeature[] = [];

  for (const habitat of habitats) {
    if (permitBox) {
      const habBox = featureBBox(habitat);
      if (habBox && !bboxesOverlap(permitBox, habBox)) continue;
    }
    try {
      const part = zonePartNear(permit, habitat);
      if (!part || !booleanIntersects(permit, part)) continue;
    } catch {
      continue;
    }
    layers.add(habitat.properties.layerId);
    hits.push(habitat);
  }

  let best = 0;
  let zoneName: string | undefined;
  // Area% only for intersecting habitats (usually few); cap to keep UI snappy
  for (const habitat of hits.slice(0, 4)) {
    const overlap = computeOverlapPercent(permit, habitat) || 100;
    if (overlap > best) {
      best = overlap;
      zoneName = habitat.properties.name;
    }
  }
  if (hits.length > 0 && best === 0) {
    best = 100;
    zoneName = hits[0].properties.name;
  }

  return {
    overlapPercent: best,
    zoneName,
    conflictLayers: [...layers],
  };
}

function alertMetaFromPermit(permit: PermitFeature) {
  const p = permit.properties;
  return {
    type: p.type,
    area: p.area,
    decision: p.decision,
    reason: p.reason,
    volumeM3: p.volumeM3,
    approvedAt: p.approvedAt,
    cadastralNr: p.cadastralNr,
    ownership: p.ownership,
  };
}

function layerLabel(layers: HabitatLayerId[] | undefined): string {
  return habitatLayerLabels(layers);
}

export function buildAlerts(
  permits: PermitFeature[],
  activeLayers?: HabitatLayerId[],
): Alert[] {
  const rulesLabel = layerLabel(activeLayers);
  const now = Date.now();

  const critical = permits
    .filter((p) => p.properties.status === 'conflict')
    .map((permit) => {
      const { id, overlapPercent, conflictZoneName, conflictLayers, type } =
        permit.properties;
      const score = quickHarmScore(permit.properties);
      const timeline = buildTimeline(permit.properties, now);
      const level =
        score >= 70 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';
      return {
        id,
        severity: 'critical' as const,
        title: 'Spatial Overlap Detected',
        description: `Permit ${id} (${type}) intersects ${overlapPercent ?? '?'}% with ${conflictZoneName ?? 'a protected zone'} — ${layerLabel(conflictLayers)}. Harm score ${score}/100 (${level}).`,
        time: 'Just now',
        overlapPercent,
        conflictZoneName,
        conflictLayers,
        harmScore: score,
        harmLevel: level as Alert['harmLevel'],
        daysLeftToDispute: timeline.daysLeftToDispute,
        nearbyPermitCount: undefined,
        ...alertMetaFromPermit(permit),
      };
    });

  const safeSample = permits
    .filter((p) => p.properties.status === 'safe')
    .slice(0, 3)
    .map((permit) => {
      const score = quickHarmScore(permit.properties);
      const timeline = buildTimeline(permit.properties, now);
      const level =
        score >= 70 ? 'critical' : score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';
      return {
        id: permit.properties.id,
        severity: 'info' as const,
        title: 'Permit Scanned - Safe',
        description: `${permit.properties.type} cleared. No spatial conflicts with ${rulesLabel}.`,
        time: 'Just now',
        harmScore: score,
        harmLevel: level as Alert['harmLevel'],
        daysLeftToDispute: timeline.daysLeftToDispute,
        ...alertMetaFromPermit(permit),
      };
    });

  return [...critical, ...safeSample];
}

/** Annotate permits against the given habitat set (used for full audit + NGO filter). */
export function annotatePermitsWithConflicts(
  permits: PermitFeature[],
  habitats: ProtectedZoneFeature[],
): PermitFeature[] {
  return permits.map((permit) => {
    const { overlapPercent, zoneName, conflictLayers } = findBestConflict(
      permit,
      habitats,
    );
    const hasConflict = overlapPercent > 0;

    return {
      ...permit,
      properties: {
        ...permit.properties,
        status: hasConflict ? 'conflict' : 'safe',
        overlapPercent: hasConflict ? overlapPercent : undefined,
        conflictZoneName: hasConflict ? zoneName : undefined,
        conflictLayers: hasConflict ? conflictLayers : undefined,
      },
    };
  });
}

/**
 * The overlap check for one notice that was loaded on its own (a deep link, the MCP, the stored scores), so it was not
 * annotated with the region list. A notice already marked as a conflict is returned unchanged.
 */
export function withHabitatOverlap(permit: PermitFeature, habitats: ProtectedZoneFeature[]): PermitFeature {
  if (permit.properties.status === 'conflict' || !habitats.length) return permit;
  return annotatePermitsWithConflicts([permit], habitats)[0];
}

export function filterHabitatsByLayers(
  zones: ProtectedZoneCollection,
  activeLayers: HabitatLayerId[],
): ProtectedZoneCollection {
  const active = new Set(activeLayers);
  return {
    type: 'FeatureCollection',
    features: zones.features.filter((f) => active.has(f.properties.layerId)),
  };
}

/** Re-filter NGO layers without re-running Turf (uses stored conflictLayers). */
export function applyHabitatLayerFilter(
  zones: ProtectedZoneCollection,
  permits: PermitCollection,
  activeLayers: HabitatLayerId[],
): {
  protectedZones: ProtectedZoneCollection;
  permits: PermitCollection;
  alerts: Alert[];
} {
  const protectedZones = filterHabitatsByLayers(zones, activeLayers);
  const active = new Set(activeLayers);

  const annotated = permits.features.map((permit) => {
    const stored = permit.properties.conflictLayers ?? [];
    const visible = stored.filter((l) => active.has(l));
    const hasConflict = visible.length > 0;

    return {
      ...permit,
      properties: {
        ...permit.properties,
        status: (hasConflict ? 'conflict' : 'safe') as PermitProperties['status'],
        conflictLayers: hasConflict ? visible : undefined,
        overlapPercent: hasConflict ? permit.properties.overlapPercent : undefined,
        conflictZoneName: hasConflict
          ? permit.properties.conflictZoneName
          : undefined,
      },
    };
  });

  const nextPermits: PermitCollection = {
    type: 'FeatureCollection',
    features: annotated,
  };
  const alerts = buildAlerts(annotated, activeLayers).sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'critical' ? -1 : 1;
  });
  return { protectedZones, permits: nextPermits, alerts };
}

/** Narrow permits + alerts by Metsaregister work type (client-side). Empty set = show all. */
export function applyWorkCodeFilter(
  input: {
    protectedZones: ProtectedZoneCollection;
    permits: PermitCollection;
    alerts: Alert[];
  },
  selectedWorkCodes: ReadonlySet<WorkCodeFilterId>,
): {
  protectedZones: ProtectedZoneCollection;
  permits: PermitCollection;
  alerts: Alert[];
} {
  if (selectedWorkCodes.size === 0) {
    return input;
  }

  const features = input.permits.features.filter((f) =>
    permitMatchesWorkCodeFilter(f.properties.workCode, selectedWorkCodes),
  );
  const visibleIds = new Set(features.map((f) => f.properties.id));

  return {
    protectedZones: input.protectedZones,
    permits: { type: 'FeatureCollection', features },
    alerts: input.alerts.filter((a) => visibleIds.has(a.id)),
  };
}

export type AuditProgressEvent =
  | { stage: 'start' }
  | {
      stage: 'permits';
      permits: PermitCollection;
      metsaregister: ApiSourceStatus;
      permitCoverage: PermitCoverage;
    }
  | {
      stage: 'habitats';
      done: number;
      total: number;
      layerId: HabitatLayerId;
    }
  | {
      stage: 'complete';
      result: SpatialAuditResult;
    };

/**
 * Progressive audit: emit permits as soon as Metsaregister returns (heat can render),
 * then habitats + conflict annotation, then complete.
 */
export async function runSpatialAuditProgressive(
  query: AuditQuery,
  onProgress: (event: AuditProgressEvent) => void,
): Promise<SpatialAuditResult> {
  onProgress({ stage: 'start' });

  const permitsPromise = fetchLoggingPermits(query.regionId, query.dateWindowId);
  const habitatsPromise = fetchProtectedZones(query.regionId, (done, total, layerId) => {
    onProgress({ stage: 'habitats', done, total, layerId });
  });

  const permitsResult = await permitsPromise;
  const datedPermits = filterPermitsByDateWindow(
    permitsResult.data,
    query.dateWindowId,
  );

  const permitCoverage: PermitCoverage = { shown: datedPermits.features.length, total: permitsResult.total };

  // Phase 1 — permits only (safe status); overview heat can show immediately
  onProgress({
    stage: 'permits',
    permits: datedPermits,
    metsaregister: permitsResult.status,
    permitCoverage,
  });

  const habitatsResult = await habitatsPromise;
  const annotated = annotatePermitsWithConflicts(
    datedPermits.features,
    habitatsResult.data.features,
  );

  const permits: PermitCollection = {
    type: 'FeatureCollection',
    features: annotated,
  };

  const alerts = buildAlerts(annotated, HABITAT_LAYER_IDS).sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'critical' ? -1 : 1;
  });

  const result: SpatialAuditResult = {
    protectedZones: habitatsResult.data,
    permits,
    alerts,
    sources: {
      eelis: habitatsResult.status,
      metsaregister: permitsResult.status,
    },
    permitCoverage,
  };

  onProgress({ stage: 'complete', result });
  return result;
}

/** Runs the spatial audit against live WFS data (with mock fallback). */
export async function runSpatialAudit(
  query: AuditQuery,
): Promise<SpatialAuditResult> {
  return runSpatialAuditProgressive(query, () => undefined);
}
