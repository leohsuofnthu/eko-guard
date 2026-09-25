import { area, booleanIntersects, intersect } from '@turf/turf';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';

import {
  DATE_WINDOWS,
  REGION_PRESETS,
  type AuditQuery,
  type DateWindowId,
  type RegionId,
} from '../config/regions';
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
  PermitFeature,
  PermitProperties,
  ProtectedZoneCollection,
  ProtectedZoneFeature,
  ProtectedZoneProperties,
  SpatialAuditResult,
} from '../types';
import { loggingPermitsGeoJSON, protectedZoneGeoJSON } from './mockData';
import { quickHarmScore } from './heatClusters';
import { buildTimeline, inferOwnership } from './riskScorecard';

function birdsUrl(regionId: RegionId): string {
  const r = REGION_PRESETS[regionId];
  return (
    `/api/eelis/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=eelis:kr_linnuala` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${r.habitatLimit}&bbox=${r.bbox}`
  );
}

function peatlandsUrl(regionId: RegionId): string {
  const r = REGION_PRESETS[regionId];
  return (
    `/api/eelis/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=eelis:sood` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${r.habitatLimit}&bbox=${r.bbox}`
  );
}

/** Omit otsuse_pohjendus (often huge) — load lazily via fetchPermitDecisionReason. */
function metsUrl(regionId: RegionId): string {
  const r = REGION_PRESETS[regionId];
  return (
    `/api/metsaregister/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=metsaregister:teatis` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${r.permitLimit}&bbox=${r.bbox}` +
    `&sortBy=otsus_kinnitatud_kp+D`
  );
}

const LAYER_META: Record<
  HabitatLayerId,
  { category: string; source: string; defaultName: string }
> = {
  birds: {
    category: 'Natura 2000 Bird Area',
    source: 'EELIS · EOÜ',
    defaultName: 'Protected bird habitat',
  },
  peatlands: {
    category: 'Peatland / Wetland',
    source: 'EELIS · Peatlands',
    defaultName: 'Protected peatland',
  },
};

function isPolygonLike(geometry: Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon';
}

const FETCH_TIMEOUT_MS = 12_000;

async function fetchGeoJSON(url: string): Promise<FeatureCollection> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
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
    window.clearTimeout(timer);
  }
}

function normalizeProtectedZones(
  raw: FeatureCollection,
  layerId: HabitatLayerId,
): ProtectedZoneCollection {
  const meta = LAYER_META[layerId];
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
        ownership: inferOwnership(
          [applicant, String(p.metskond ?? ''), String(p.omanik ?? '')]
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

async function fetchBirdZones(regionId: RegionId): Promise<{
  data: ProtectedZoneCollection;
  status: ApiSourceStatus;
}> {
  try {
    const raw = await fetchGeoJSON(birdsUrl(regionId));
    const data = normalizeProtectedZones(raw, 'birds');
    if (data.features.length === 0) {
      console.warn('EELIS birds returned 0 features — using mock fallback');
      return {
        data: {
          type: 'FeatureCollection',
          features: structuredClone(protectedZoneGeoJSON).features.filter(
            (f) => f.properties.layerId === 'birds',
          ),
        },
        status: 'fallback',
      };
    }
    console.log(`EELIS live: ${data.features.length} bird areas`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn('EELIS birds fetch failed — mock fallback', error);
    return {
      data: {
        type: 'FeatureCollection',
        features: structuredClone(protectedZoneGeoJSON).features.filter(
          (f) => f.properties.layerId === 'birds',
        ),
      },
      status: 'fallback',
    };
  }
}

async function fetchPeatlandZones(regionId: RegionId): Promise<{
  data: ProtectedZoneCollection;
  status: ApiSourceStatus;
}> {
  try {
    const raw = await fetchGeoJSON(peatlandsUrl(regionId));
    const data = normalizeProtectedZones(raw, 'peatlands');
    console.log(`EELIS peatlands (sood): ${data.features.length} features`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn('EELIS peatlands fetch failed — using mock fallback', error);
    return {
      data: {
        type: 'FeatureCollection',
        features: structuredClone(protectedZoneGeoJSON).features.filter(
          (f) => f.properties.layerId === 'peatlands',
        ),
      },
      status: 'fallback',
    };
  }
}

export async function fetchProtectedZones(regionId: RegionId): Promise<{
  data: ProtectedZoneCollection;
  status: ApiSourceStatus;
}> {
  const [birds, peatlands] = await Promise.all([
    fetchBirdZones(regionId),
    fetchPeatlandZones(regionId),
  ]);

  const data: ProtectedZoneCollection = {
    type: 'FeatureCollection',
    features: [...birds.data.features, ...peatlands.data.features],
  };

  const status: ApiSourceStatus =
    birds.status === 'live' || peatlands.status === 'live'
      ? 'live'
      : birds.status === 'fallback'
        ? 'fallback'
        : 'error';

  return { data, status };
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

export async function fetchLoggingPermits(regionId: RegionId): Promise<{
  data: PermitCollection;
  status: ApiSourceStatus;
}> {
  try {
    const raw = await fetchGeoJSON(metsUrl(regionId));
    const data = normalizePermits(raw);
    if (data.features.length === 0) {
      console.warn('Metsaregister returned 0 permits in bbox — using mock fallback');
      return {
        data: withMockApprovalMs(structuredClone(loggingPermitsGeoJSON)),
        status: 'fallback',
      };
    }
    console.log(`Metsaregister live: ${data.features.length} permits (newest first)`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn('Metsaregister fetch failed — mock fallback', error);
    return {
      data: withMockApprovalMs(structuredClone(loggingPermitsGeoJSON)),
      status: 'fallback',
    };
  }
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

/** Ensure demo permits have approvedAtMs for date filtering. */
function withMockApprovalMs(data: PermitCollection): PermitCollection {
  return {
    type: 'FeatureCollection',
    features: data.features.map((f) => {
      if (f.properties.approvedAtMs) return f;
      const parsed = f.properties.approvedAt
        ? new Date(f.properties.approvedAt).getTime()
        : Date.now();
      return {
        ...f,
        properties: {
          ...f.properties,
          approvedAtMs: Number.isNaN(parsed) ? Date.now() : parsed,
        },
      };
    }),
  };
}

function featureBBox(feature: Feature): [number, number, number, number] | null {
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

function computeOverlapPercent(
  permit: Feature,
  protectedZone: Feature,
): number {
  try {
    if (!booleanIntersects(permit, protectedZone)) return 0;

    const intersection = intersect({
      type: 'FeatureCollection',
      features: [
        permit as Feature<Polygon | MultiPolygon>,
        protectedZone as Feature<Polygon | MultiPolygon>,
      ],
    });

    if (!intersection) return 0;

    const permitArea = area(permit);
    if (permitArea === 0) return 0;

    return Math.round((area(intersection) / permitArea) * 100);
  } catch (error) {
    console.error('Turf intersection error:', error);
    return 0;
  }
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
      if (!booleanIntersects(permit, habitat)) continue;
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
  if (!layers?.length) return 'active NGO protection rules';
  const labels = layers.map((id) =>
    id === 'birds' ? 'bird areas (EOÜ)' : 'peatlands (wetland NGO)',
  );
  return labels.join(' and ');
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
  | {
      stage: 'permits';
      permits: PermitCollection;
      metsaregister: ApiSourceStatus;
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
  const permitsPromise = fetchLoggingPermits(query.regionId);
  const habitatsPromise = fetchProtectedZones(query.regionId);

  const permitsResult = await permitsPromise;
  const datedPermits = filterPermitsByDateWindow(
    permitsResult.data,
    query.dateWindowId,
  );

  // Phase 1 — permits only (safe status); overview heat can show immediately
  onProgress({
    stage: 'permits',
    permits: datedPermits,
    metsaregister: permitsResult.status,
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

  const alerts = buildAlerts(annotated, ['birds', 'peatlands']).sort((a, b) => {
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
