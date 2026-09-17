import { area, booleanIntersects, intersect } from '@turf/turf';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';

import type {
  Alert,
  ApiSourceStatus,
  PermitCollection,
  PermitFeature,
  PermitProperties,
  ProtectedZoneCollection,
  ProtectedZoneFeature,
  ProtectedZoneProperties,
  SpatialAuditResult,
} from '../types';
import { loggingPermitsGeoJSON, protectedZoneGeoJSON } from './mockData';

/** Southern Estonia (Karula region) — keeps payloads browser-safe */
const BBOX = '26.2,57.55,26.85,57.9,EPSG:4326';
const PERMIT_LIMIT = 80;
const HABITAT_LIMIT = 40;

const EELIS_URL =
  `/api/eelis/ows?service=WFS&version=2.0.0&request=GetFeature` +
  `&typeNames=eelis:kr_linnuala` +
  `&outputFormat=application/json&srsName=EPSG:4326` +
  `&count=${HABITAT_LIMIT}&bbox=${BBOX}`;

const METS_URL =
  `/api/metsaregister/ows?service=WFS&version=2.0.0&request=GetFeature` +
  `&typeNames=metsaregister:teatis` +
  `&outputFormat=application/json&srsName=EPSG:4326` +
  `&count=${PERMIT_LIMIT}&bbox=${BBOX}`;

const WORK_TYPE_LABELS: Record<string, string> = {
  LR: 'Lageraie (Clear-cutting)',
  HR: 'Harvendusraie (Thinning)',
  AR: 'Aegjärkne raie',
  VR: 'Veerraie',
  TR: 'Trassiraie',
  RR: 'Sanitaarraie',
};

function isPolygonLike(geometry: Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon';
}

async function fetchGeoJSON(url: string): Promise<FeatureCollection> {
  const response = await fetch(url);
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
}

function normalizeProtectedZones(
  raw: FeatureCollection,
): ProtectedZoneCollection {
  const features: ProtectedZoneFeature[] = raw.features
    .filter((f) => isPolygonLike(f.geometry))
    .map((f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const props: ProtectedZoneProperties = {
        name: String(p.nimi ?? p.name ?? 'Protected habitat'),
        category: 'Natura 2000 Bird Area',
        source: 'EELIS (live)',
        code: p.rah_kood ? String(p.rah_kood) : p.kr_kood ? String(p.kr_kood) : undefined,
      };
      return {
        type: 'Feature',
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

function normalizePermits(raw: FeatureCollection): PermitCollection {
  const features: PermitFeature[] = raw.features
    .filter((f) => isPolygonLike(f.geometry))
    .map((f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const workCode = String(p.too_kood ?? '');
      const reasonRaw = p.otsuse_pohjendus;
      const reason =
        typeof reasonRaw === 'string' && reasonRaw.trim()
          ? reasonRaw.trim()
          : undefined;

      const props: PermitProperties = {
        id: String(p.teatise_nr ?? p.sys_id ?? f.id ?? 'UNKNOWN'),
        status: 'safe',
        type: WORK_TYPE_LABELS[workCode] ?? (workCode || 'Unknown felling type'),
        area: p.pindala != null ? `${p.pindala} ha` : 'n/a',
        applicant:
          (p.kinnistu_nimetus as string) ||
          (p.metskond as string) ||
          (p.katastri_nr ? `Cadastral ${p.katastri_nr}` : 'Unknown applicant'),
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
        validUntil: formatDate(p.kehtiv_kuni),
        compartmentNr:
          p.eraldise_nr != null ? String(p.eraldise_nr) : undefined,
      };
      return {
        type: 'Feature',
        id: f.id,
        geometry: f.geometry as PermitFeature['geometry'],
        properties: props,
      };
    });

  return { type: 'FeatureCollection', features };
}

export async function fetchProtectedZones(): Promise<{
  data: ProtectedZoneCollection;
  status: ApiSourceStatus;
}> {
  try {
    const raw = await fetchGeoJSON(EELIS_URL);
    const data = normalizeProtectedZones(raw);
    if (data.features.length === 0) {
      console.warn('EELIS returned 0 features in bbox — using mock fallback');
      return {
        data: structuredClone(protectedZoneGeoJSON),
        status: 'fallback',
      };
    }
    console.log(`EELIS live: ${data.features.length} bird areas`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn('EELIS fetch failed — mock fallback', error);
    return {
      data: structuredClone(protectedZoneGeoJSON),
      status: 'fallback',
    };
  }
}

export async function fetchLoggingPermits(): Promise<{
  data: PermitCollection;
  status: ApiSourceStatus;
}> {
  try {
    const raw = await fetchGeoJSON(METS_URL);
    const data = normalizePermits(raw);
    if (data.features.length === 0) {
      console.warn('Metsaregister returned 0 permits in bbox — using mock fallback');
      return {
        data: structuredClone(loggingPermitsGeoJSON),
        status: 'fallback',
      };
    }
    console.log(`Metsaregister live: ${data.features.length} permits`);
    return { data, status: 'live' };
  } catch (error) {
    console.warn('Metsaregister fetch failed — mock fallback', error);
    return {
      data: structuredClone(loggingPermitsGeoJSON),
      status: 'fallback',
    };
  }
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
): { overlapPercent: number; zoneName?: string } {
  let best = 0;
  let zoneName: string | undefined;

  for (const habitat of habitats) {
    const overlap = computeOverlapPercent(permit, habitat);
    if (overlap > best) {
      best = overlap;
      zoneName = habitat.properties.name;
    }
  }

  return { overlapPercent: best, zoneName };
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
  };
}

function buildAlerts(permits: PermitFeature[]): Alert[] {
  const critical = permits
    .filter((p) => p.properties.status === 'conflict')
    .map((permit) => {
      const { id, overlapPercent, conflictZoneName, type } = permit.properties;
      return {
        id,
        severity: 'critical' as const,
        title: 'Spatial Overlap Detected',
        description: `Permit ${id} (${type}) intersects ${overlapPercent ?? '?'}% with ${conflictZoneName ?? 'a protected bird area'} (EELIS Natura 2000).`,
        time: 'Just now',
        overlapPercent,
        conflictZoneName,
        ...alertMetaFromPermit(permit),
      };
    });

  const safeSample = permits
    .filter((p) => p.properties.status === 'safe')
    .slice(0, 3)
    .map((permit) => ({
      id: permit.properties.id,
      severity: 'info' as const,
      title: 'Permit Scanned - Safe',
      description: `${permit.properties.type} cleared. No spatial conflicts with active Ornithological Society rules.`,
      time: 'Just now',
      ...alertMetaFromPermit(permit),
    }));

  return [...critical, ...safeSample];
}

/** Runs the spatial audit against live WFS data (with mock fallback). */
export async function runSpatialAudit(): Promise<SpatialAuditResult> {
  const [habitatsResult, permitsResult] = await Promise.all([
    fetchProtectedZones(),
    fetchLoggingPermits(),
  ]);

  const protectedZones = habitatsResult.data;
  const habitats = protectedZones.features;

  const permits: PermitCollection = {
    type: 'FeatureCollection',
    features: permitsResult.data.features.map((permit) => {
      const { overlapPercent, zoneName } = findBestConflict(permit, habitats);
      const hasConflict = overlapPercent > 0;

      return {
        ...permit,
        properties: {
          ...permit.properties,
          status: hasConflict ? 'conflict' : 'safe',
          overlapPercent: hasConflict ? overlapPercent : undefined,
          conflictZoneName: hasConflict ? zoneName : undefined,
        },
      };
    }),
  };

  const alerts = buildAlerts(permits.features).sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'critical' ? -1 : 1;
  });

  return {
    protectedZones,
    permits,
    alerts,
    sources: {
      eelis: habitatsResult.status,
      metsaregister: permitsResult.status,
    },
  };
}
