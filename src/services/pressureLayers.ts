import { area, bbox as turfBbox, centroid } from '@turf/turf';
import type { Feature, Geometry } from 'geojson';
import { useEffect, useMemo, useState } from 'react';

import {
  FELLING_WEIGHT,
  UNKNOWN_FELLING_WEIGHT,
  FETCH_RADII_KM,
  MINING_DEPOSIT_WEIGHT,
  MINING_LEASE_WEIGHT,
  fetchRadiusFor,
  type PressureSource,
} from '../config/accumulatedImpact';
import type { PermitFeature } from '../types';

/** A nearby activity reduced to what scoring needs (no geometry kept). */
export interface PressureItem {
  source: PressureSource;
  label: string;
  /** Centre, used only for display ordering. */
  lon: number;
  lat: number;
  /** [minLon, minLat, maxLon, maxLat] — distance is measured to the nearest bbox edge. */
  box: [number, number, number, number];
  areaHa: number;
  /** Calendar year of the activity; null when the layer has no date. */
  year: number | null;
  isBird?: boolean;
  /** Notice number, so a permit is never counted against itself. */
  id?: string;
  /** Multiplier on magnitude (felling type for permits); 1 when absent. */
  weight?: number;
  /** Notices only: approval date (YYYY-MM-DD) and felling code (LR, AR, HR …). */
  date?: string | null;
  code?: string;
}

export interface PressureData {
  items: PressureItem[];
  /** Layers that failed to load (scores are then an underestimate). */
  failed: string[];
  /** Layers where more features matched than we downloaded. */
  truncated: string[];
}

interface LayerSpec {
  name: string;
  typeName: string;
  source: PressureSource;
  count: number;
  label: (p: Record<string, unknown>) => string;
  year: (p: Record<string, unknown>) => number | null;
  keep?: (p: Record<string, unknown>) => boolean;
  isBird?: (p: Record<string, unknown>) => boolean;
  /** Restrict the download to these properties (notice layers are large). */
  props?: string;
  /** Area from an attribute, when the layer carries one. */
  areaHa?: (p: Record<string, unknown>) => number | null;
  id?: (p: Record<string, unknown>) => string;
  weight?: (p: Record<string, unknown>) => number;
  date?: (p: Record<string, unknown>) => string | null;
  code?: (p: Record<string, unknown>) => string;
}

const str = (v: unknown): string => (v == null ? '' : String(v));

function yearFrom(v: unknown): number | null {
  const m = /^(\d{4})/.exec(str(v));
  return m ? Number(m[1]) : null;
}

const NOTICE_PROPS = 'shape,teatise_nr,pindala,too_kood,otsus_kinnitatud_kp';

function noticeSpec(name: string, typeName: string, count: number): LayerSpec {
  return {
    name,
    typeName,
    source: 'permit',
    count,
    props: NOTICE_PROPS,
    label: (p) => `Notice ${str(p.teatise_nr)} (${str(p.too_kood) || '?'}) ${str(p.otsus_kinnitatud_kp).slice(0, 4)}`,
    year: (p) => yearFrom(p.otsus_kinnitatud_kp),
    areaHa: (p) => (typeof p.pindala === 'number' ? p.pindala : null),
    id: (p) => str(p.teatise_nr),
    weight: (p) => FELLING_WEIGHT[str(p.too_kood)] ?? UNKNOWN_FELLING_WEIGHT,
    date: (p) => str(p.otsus_kinnitatud_kp).slice(0, 10) || null,
    code: (p) => str(p.too_kood),
  };
}

const LAYERS: LayerSpec[] = [
  noticeSpec('Valid notices', 'metsaregister:teatis', 4000),
  noticeSpec('Archived notices', 'metsaregister:teatis_arhiiv', 6000),
  {
    name: 'Clearcuts 2011–2016',
    typeName: 'veeveeb:lageraiealad',
    source: 'clearcut',
    count: 1500,
    label: (p) => `Clearcut ${str(p.periood_a) || '?'}–${str(p.periood_o) || '?'}`,
    year: (p) => yearFrom(p.periood_o),
  },
  {
    name: 'Mineral deposits',
    typeName: 'kponahtused:kpo_avalik_ressurss_251',
    source: 'mining',
    count: 400,
    label: (p) => `Deposit ${str(p.nimetus)}`.trim(),
    year: () => null,
    keep: (p) => str(p.seisund_nimetus) === 'Kehtiv',
    // A registered resource is not an extraction: it counts for a third of a same-size clearcut.
    weight: () => MINING_DEPOSIT_WEIGHT,
  },
  {
    name: 'Mining leases',
    typeName: 'katri:usage_give_mining_action',
    source: 'mining',
    count: 100,
    label: (p) => `Mining lease ${str(p.kasutusse_votja)}`.trim(),
    year: () => null,
    // A granted right to extract is closer to real disturbance, but still not proof that digging has started.
    weight: () => MINING_LEASE_WEIGHT,
  },
  {
    name: 'Peat fields',
    typeName: 'etak:e_307_turbavali_a',
    source: 'peat',
    count: 300,
    label: () => 'Peat extraction field',
    year: () => null,
  },
  {
    name: 'Protected species',
    typeName: 'eelis:liigi_alamkirjed_avalik',
    source: 'species',
    count: 800,
    label: (p) => str(p.nimi),
    year: (p) => yearFrom(p.vaatluskpv),
    isBird: (p) => str(p.tyyp).includes('Linnud'),
  },
];

export function bboxParam(lon: number, lat: number, boxKm: number): string {
  const dLat = boxKm / 111;
  const dLon = boxKm / (111 * Math.cos((lat * Math.PI) / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat].join(',') + ',EPSG:4326';
}

function toItem(
  spec: LayerSpec,
  f: Feature<Geometry, Record<string, unknown>>,
): PressureItem | null {
  if (!f.geometry) return null;
  const props = f.properties ?? {};
  if (spec.keep && !spec.keep(props)) return null;
  const [minLon, minLat, maxLon, maxLat] = turfBbox(f);
  const [lon, lat] = centroid(f).geometry.coordinates;
  const poly = f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon';
  return {
    source: spec.source,
    label: spec.label(props),
    lon,
    lat,
    box: [minLon, minLat, maxLon, maxLat],
    areaHa: spec.areaHa?.(props) ?? (poly ? area(f) / 10_000 : 0),
    year: spec.year(props),
    isBird: spec.isBird?.(props),
    id: spec.id?.(props),
    weight: spec.weight?.(props),
    date: spec.date?.(props),
    code: spec.code?.(props),
  };
}

async function fetchLayer(
  spec: LayerSpec,
  lon: number,
  lat: number,
  boxKm: number,
  signal: AbortSignal,
): Promise<{ items: PressureItem[]; truncated: boolean }> {
  const url =
    `/api/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=${encodeURIComponent(spec.typeName)}` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${spec.count}&bbox=${bboxParam(lon, lat, boxKm)}` +
    (spec.props ? `&propertyName=${spec.props}` : '');
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${spec.name}: HTTP ${res.status}`);
  const json = (await res.json()) as {
    features?: Feature<Geometry, Record<string, unknown>>[];
    numberMatched?: number;
  };
  const features = json.features ?? [];
  const items = features
    .map((f) => toItem(spec, f))
    .filter((i): i is PressureItem => i !== null);
  return { items, truncated: (json.numberMatched ?? 0) > features.length };
}

/** Cached per permit and box size. A larger cached box also serves smaller radii. */
const cache = new Map<string, PressureData>();

function cachedFor(id: string, boxKm: number): PressureData | undefined {
  for (const r of FETCH_RADII_KM) {
    if (r >= boxKm) {
      const hit = cache.get(`${id}|${r}`);
      if (hit) return hit;
    }
  }
  return undefined;
}

export async function fetchPressureNear(
  lon: number,
  lat: number,
  boxKm: number,
  signal: AbortSignal,
  /** Sources to leave out, e.g. 'permit' when the caller already holds its own copy of the notices. */
  exclude: PressureSource[] = [],
): Promise<PressureData> {
  const layers = LAYERS.filter((spec) => !exclude.includes(spec.source));
  const results = await Promise.allSettled(
    layers.map((spec) => fetchLayer(spec, lon, lat, boxKm, signal)),
  );
  const data: PressureData = { items: [], failed: [], truncated: [] };
  const seen = new Set<string>();
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      for (const item of r.value.items) {
        // A notice can sit in both the valid and archived layers; count it once.
        if (item.id) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
        }
        data.items.push(item);
      }
      if (r.value.truncated) data.truncated.push(layers[i].name);
    } else {
      data.failed.push(layers[i].name);
    }
  });
  return data;
}

export type PressureState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: PressureData };

/** Loads activity layers around the focused permit for the radius in use; cached per permit. */
export function usePressureNearby(focus: PermitFeature | null, radiusKm: number): PressureState {
  const id = focus?.properties.id ?? null;
  const boxKm = fetchRadiusFor(radiusKm);
  const [loaded, setLoaded] = useState<{ key: string; data: PressureData } | null>(null);
  const cached = id ? cachedFor(id, boxKm) : undefined;
  const key = id ? `${id}|${boxKm}` : '';

  useEffect(() => {
    if (!focus || !id || cachedFor(id, boxKm)) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    const [lon, lat] = centroid(focus).geometry.coordinates;
    fetchPressureNear(lon, lat, boxKm, ctrl.signal)
      .then((data) => {
        // A fully failed load is not cached so reopening the card retries.
        if (data.failed.length < LAYERS.length) cache.set(`${id}|${boxKm}`, data);
        if (!ctrl.signal.aborted) setLoaded({ key: `${id}|${boxKm}`, data });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [focus, id, boxKm]);

  // The same object while the data is the same: a new one on every render made every memo below recompute the geometry.
  const data = !id ? undefined : (cached ?? (loaded?.key === key ? loaded.data : undefined));
  return useMemo(
    () => (!id ? { status: 'idle' } : data ? { status: 'ready', data } : { status: 'loading' }),
    [id, data],
  );
}
