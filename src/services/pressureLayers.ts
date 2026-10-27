import { area, bbox as turfBbox, centroid } from '@turf/turf';
import type { Feature, Geometry } from 'geojson';
import { useEffect, useState } from 'react';

import { MAX_RADIUS_KM, type PressureSource } from '../config/accumulatedImpact';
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
  /** Multiplier on magnitude (felling type for permits); 1 when absent. */
  weight?: number;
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
}

const str = (v: unknown): string => (v == null ? '' : String(v));

function yearFrom(v: unknown): number | null {
  const m = /^(\d{4})/.exec(str(v));
  return m ? Number(m[1]) : null;
}

const LAYERS: LayerSpec[] = [
  {
    name: 'Past clearcuts',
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
  },
  {
    name: 'Mining leases',
    typeName: 'katri:usage_give_mining_action',
    source: 'mining',
    count: 100,
    label: (p) => `Mining lease ${str(p.kasutusse_votja)}`.trim(),
    year: () => null,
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

function bboxParam(lon: number, lat: number): string {
  const dLat = MAX_RADIUS_KM / 111;
  const dLon = MAX_RADIUS_KM / (111 * Math.cos((lat * Math.PI) / 180));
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
    areaHa: poly ? area(f) / 10_000 : 0,
    year: spec.year(props),
    isBird: spec.isBird?.(props),
  };
}

async function fetchLayer(
  spec: LayerSpec,
  lon: number,
  lat: number,
  signal: AbortSignal,
): Promise<{ items: PressureItem[]; truncated: boolean }> {
  const url =
    `/api/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=${encodeURIComponent(spec.typeName)}` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${spec.count}&bbox=${bboxParam(lon, lat)}`;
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

const cache = new Map<string, PressureData>();

export async function fetchPressureNear(
  lon: number,
  lat: number,
  signal: AbortSignal,
): Promise<PressureData> {
  const results = await Promise.allSettled(
    LAYERS.map((spec) => fetchLayer(spec, lon, lat, signal)),
  );
  const data: PressureData = { items: [], failed: [], truncated: [] };
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      data.items.push(...r.value.items);
      if (r.value.truncated) data.truncated.push(LAYERS[i].name);
    } else {
      data.failed.push(LAYERS[i].name);
    }
  });
  return data;
}

export type PressureState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: PressureData };

/** Loads pressure layers around the focused permit; results are cached per permit. */
export function usePressureNearby(focus: PermitFeature | null): PressureState {
  const id = focus?.properties.id ?? null;
  const [loaded, setLoaded] = useState<{ id: string; data: PressureData } | null>(null);
  const cached = id ? cache.get(id) : undefined;

  useEffect(() => {
    if (!focus || !id || cache.has(id)) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    const [lon, lat] = centroid(focus).geometry.coordinates;
    fetchPressureNear(lon, lat, ctrl.signal)
      .then((data) => {
        // A fully failed load is not cached so reopening the card retries.
        if (data.failed.length < LAYERS.length) cache.set(id, data);
        if (!ctrl.signal.aborted) setLoaded({ id, data });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [focus, id]);

  if (!id) return { status: 'idle' };
  if (cached) return { status: 'ready', data: cached };
  if (loaded?.id === id) return { status: 'ready', data: loaded.data };
  return { status: 'loading' };
}
