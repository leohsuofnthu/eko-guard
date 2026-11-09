import { centroid } from '@turf/turf';
import type { Feature, Point } from 'geojson';

import { HABITAT_LAYERS } from '../config/habitatLayers';
import type { PermitCollection, PermitFeature, PermitProperties } from '../types';

/** ~15–25 km cells at Estonia latitudes — clickable, not blurry. */
const CELL_DEG = 0.22;

export interface HeatCluster {
  id: string;
  lat: number;
  lon: number;
  count: number;
  conflictCount: number;
  maxHarm: number;
  avgHarm: number;
  permitIds: string[];
}

export interface PermitRiskIndex {
  byId: Map<string, { score: number; level: string }>;
}

function levelFor(score: number): string {
  if (score >= 70) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

/**
 * Fast heat weight (O(n)) — avoids full neighborhood scorecard freeze on large WFS loads.
 * Detail modal still uses buildHarmScorecard.
 */
export function quickHarmScore(p: PermitProperties): number {
  let score = 12;
  const layers = p.conflictLayers ?? [];
  if (p.status === 'conflict' || layers.length > 0) score += 28;
  for (const layer of HABITAT_LAYERS) {
    if (layers.includes(layer.id)) score += layer.harmBoost;
  }
  if (p.workCode === 'LR' || /lageraie|clear-?cut/i.test(p.type)) score += 12;
  if (typeof p.volumeM3 === 'number' && p.volumeM3 >= 300) score += 6;
  if (p.approvedAtMs != null) {
    const days = Math.floor((Date.now() - p.approvedAtMs) / 86_400_000);
    if (days >= 0 && days <= 30) score += 8;
  }
  return Math.min(100, score);
}

export function buildPermitRiskIndex(permits: PermitCollection): PermitRiskIndex {
  const byId = new Map<string, { score: number; level: string }>();
  for (const f of permits.features) {
    const score = quickHarmScore(f.properties);
    byId.set(f.properties.id, { score, level: levelFor(score) });
  }
  return { byId };
}

function cellKey(lat: number, lon: number): string {
  const iy = Math.floor(lat / CELL_DEG);
  const ix = Math.floor(lon / CELL_DEG);
  return `${ix}:${iy}`;
}

function permitPoint(feature: PermitFeature): { lat: number; lon: number } | null {
  try {
    const c = centroid(feature as Feature) as Feature<Point>;
    const [lon, lat] = c.geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { lat, lon };
  } catch {
    return null;
  }
}

/**
 * Grid clusters for overview heatmap. Intensity from quick harm weights.
 */
export function buildHeatClusters(
  permits: PermitCollection,
  riskIndex?: PermitRiskIndex,
): HeatCluster[] {
  const index = riskIndex ?? buildPermitRiskIndex(permits);
  const buckets = new Map<
    string,
    {
      sumLat: number;
      sumLon: number;
      n: number;
      conflictCount: number;
      harmSum: number;
      maxHarm: number;
      permitIds: string[];
    }
  >();

  for (const f of permits.features) {
    const pt = permitPoint(f);
    if (!pt) continue;
    const key = cellKey(pt.lat, pt.lon);
    const harm = index.byId.get(f.properties.id)?.score ?? 20;
    let b = buckets.get(key);
    if (!b) {
      b = {
        sumLat: 0,
        sumLon: 0,
        n: 0,
        conflictCount: 0,
        harmSum: 0,
        maxHarm: 0,
        permitIds: [],
      };
      buckets.set(key, b);
    }
    b.sumLat += pt.lat;
    b.sumLon += pt.lon;
    b.n += 1;
    b.harmSum += harm;
    b.maxHarm = Math.max(b.maxHarm, harm);
    if (f.properties.status === 'conflict') b.conflictCount += 1;
    b.permitIds.push(f.properties.id);
  }

  return [...buckets.entries()]
    .map(([id, b]) => ({
      id,
      lat: b.sumLat / b.n,
      lon: b.sumLon / b.n,
      count: b.n,
      conflictCount: b.conflictCount,
      maxHarm: b.maxHarm,
      avgHarm: Math.round(b.harmSum / b.n),
      permitIds: b.permitIds,
    }))
    .sort((a, b) => b.maxHarm - a.maxHarm || b.count - a.count);
}

/**
 * Red for a cell that holds a notice on protected habitat (or a very high weight), a calm green for the rest.
 * It used to be amber for nearly every cell, because any clear-cut passes the 25-point line, so colour told nothing.
 */
export function heatColor(maxHarm: number, conflictCount: number): string {
  return conflictCount > 0 || maxHarm >= 70 ? '#be123c' : '#3f8a6f';
}

/**
 * Radius in px. It grows with the square root of the count and stops at 15, so a cell of 40 notices is only a little
 * bigger than one of 4 and neighbouring cells stay apart. It used to stop at 28 after six notices, which turned a
 * national load of 2,000 notices into one solid mass.
 */
export function heatRadius(count: number): number {
  return Math.min(15, 4 + Math.sqrt(count) * 1.8);
}

export function permitsInCluster(
  permits: PermitCollection,
  cluster: HeatCluster,
): PermitFeature[] {
  const set = new Set(cluster.permitIds);
  return permits.features.filter((f) => set.has(f.properties.id));
}
