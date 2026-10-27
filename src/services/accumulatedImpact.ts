import { area, bbox as turfBbox, centroid } from '@turf/turf';

import {
  BIRD_FLAG_KM,
  BIRD_HA_EQ,
  FELLING_WEIGHT,
  MAX_ITEM_HA,
  PRESSURE_SOURCE_BY_ID,
  PRESSURE_SOURCES,
  SOURCE_DENSITY_SCALE,
  SPECIES_HA_EQ,
  UNKNOWN_FELLING_WEIGHT,
  impactLevel,
  pressureTier,
  type Tier,
  type ImpactLevel,
  type ImpactSettings,
  type PressureSource,
} from '../config/accumulatedImpact';
import { HABITAT_LAYER_BY_ID } from '../config/habitatLayers';
import type { PermitCollection, PermitFeature } from '../types';
import { buildTimeline } from './riskScorecard';
import type { PressureItem } from './pressureLayers';

export interface SourceBreakdown {
  source: PressureSource;
  count: number;
  /** Hectare-equivalents after distance and age weighting. */
  points: number;
  /** 0–100 sub-score from this source's density inside the radius. */
  score: number;
  nearestKm: number | null;
}

export interface AccumulatedImpact {
  score: number;
  level: ImpactLevel;
  totalPoints: number;
  bySource: SourceBreakdown[];
  /** Items inside the radius and window, heaviest first. dx/dy are km east/north of the focus. */
  inRange: ScoredItem[];
}

export interface ScoredItem {
  item: PressureItem;
  km: number;
  points: number;
  dx: number;
  dy: number;
}

const EARTH_KM = 6371;

/** Distance in km from a point to the nearest point of a bbox (0 when inside). */
export function distanceToBoxKm(
  lon: number,
  lat: number,
  box: [number, number, number, number],
): number {
  const nLon = Math.min(Math.max(lon, box[0]), box[2]);
  const nLat = Math.min(Math.max(lat, box[1]), box[3]);
  return haversineKm(lon, lat, nLon, nLat);
}

function haversineKm(lon: number, lat: number, nLon: number, nLat: number): number {
  const rad = Math.PI / 180;
  const dLat = (nLat - lat) * rad;
  const dLon = (nLon - lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(nLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function permitAreaHa(p: PermitFeature): number {
  const parsed = Number.parseFloat(p.properties.area);
  return Number.isFinite(parsed) ? parsed : area(p) / 10_000;
}

/** Other permits as pressure items. Undated permits count as current (existing app convention). */
export function permitsToItems(
  permits: PermitCollection | null,
  focusId: string,
): PressureItem[] {
  if (!permits) return [];
  const items: PressureItem[] = [];
  for (const p of permits.features) {
    if (p.properties.id === focusId) continue;
    const [lon, lat] = centroid(p).geometry.coordinates;
    const [minLon, minLat, maxLon, maxLat] = turfBbox(p);
    items.push({
      source: 'permit',
      label: `Permit ${p.properties.id} (${p.properties.type || p.properties.workCode || 'felling'})`,
      lon,
      lat,
      box: [minLon, minLat, maxLon, maxLat],
      areaHa: permitAreaHa(p),
      weight:
        FELLING_WEIGHT[p.properties.workCode ?? ''] ?? UNKNOWN_FELLING_WEIGHT,
      year: p.properties.approvedAtMs ? new Date(p.properties.approvedAtMs).getFullYear() : null,
    });
  }
  return items;
}

/**
 * Score = 100 * (1 - exp(-Σ magnitude × distanceWeight × ageWeight / SCORE_SCALE_HA)).
 * distanceWeight fades linearly to 0 at the radius; ageWeight halves every half-life.
 * Heuristic and uncalibrated: a ranking aid, not a legal determination.
 */
export function computeAccumulatedImpact(
  focus: PermitFeature,
  items: PressureItem[],
  settings: ImpactSettings,
  now: number = Date.now(),
): AccumulatedImpact {
  const [lon, lat] = centroid(focus).geometry.coordinates;
  const thisYear = new Date(now).getFullYear();

  const by = new Map<PressureSource, SourceBreakdown>(
    PRESSURE_SOURCES.map((s) => [s.id, { source: s.id, count: 0, points: 0, score: 0, nearestKm: null }]),
  );
  const scored: ScoredItem[] = [];
  // Species: count each distinct species once (its strongest record), not every sighting.
  const bestSpecies = new Map<string, ScoredItem>();

  for (const item of items) {
    const km = distanceToBoxKm(lon, lat, item.box);
    if (km >= settings.radiusKm) continue;

    const age = item.year == null ? null : Math.max(0, thisYear - item.year);
    if (age != null && age > settings.windowYears) continue;

    const half = PRESSURE_SOURCE_BY_ID[item.source].halfLifeYears;
    const ageWeight = age == null || half == null ? 1 : 0.5 ** (age / half);
    const distWeight = 1 - km / settings.radiusKm;

    const magnitude =
      item.source === 'species'
        ? item.isBird
          ? BIRD_HA_EQ
          : SPECIES_HA_EQ
        : Math.min(item.areaHa, MAX_ITEM_HA) * (item.weight ?? 1);

    const points = magnitude * distWeight * ageWeight;
    const nLon = Math.min(Math.max(lon, item.box[0]), item.box[2]);
    const nLat = Math.min(Math.max(lat, item.box[1]), item.box[3]);
    const entry: ScoredItem = {
      item,
      km,
      points,
      dx: (nLon - lon) * 111.32 * Math.cos((lat * Math.PI) / 180),
      dy: (nLat - lat) * 110.57,
    };
    if (item.source === 'species') {
      const prev = bestSpecies.get(item.label);
      if (!prev || points > prev.points) bestSpecies.set(item.label, entry);
      continue;
    }
    scored.push(entry);
  }
  scored.push(...bestSpecies.values());

  for (const { item, km, points } of scored) {
    const row = by.get(item.source)!;
    row.count += 1;
    row.points += points;
    row.nearestKm = row.nearestKm == null ? km : Math.min(row.nearestKm, km);
  }

  // Weighted capacity of the disc: linear fade integrates to π r² / 3.
  const discHa = (100 * Math.PI * settings.radiusKm ** 2) / 3;
  let remaining = 1;
  for (const r of by.values()) {
    r.score = 100 * (1 - Math.exp(-r.points / discHa / SOURCE_DENSITY_SCALE[r.source]));
    remaining *= 1 - r.score / 100;
  }
  // Noisy-or: any source can raise the score, but none can reach 100 alone.
  const score = Math.round(100 * (1 - remaining));
  const totalPoints = [...by.values()].reduce((sum, r) => sum + r.points, 0);

  return {
    score,
    level: impactLevel(score),
    totalPoints,
    bySource: [...by.values()],
    inRange: scored.sort((a, b) => b.points - a.points),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface Fact {
  source: PressureSource;
  text: string;
}

export interface Assessment {
  impact: AccumulatedImpact;
  pressure: Tier;
  /** 'none' means no public record — not "safe": the most protected species are hidden. */
  sensitivity: Tier | 'none';
  sensitivityReasons: string[];
  facts: Fact[];
  gaps: string[];
  action: string;
  daysLeftToDispute: number | null;
}

/** Turns the numbers into tiers, plain-language facts, blind spots and a suggested next step. */
export function assessImpact(
  focus: PermitFeature,
  impact: AccumulatedImpact,
  settings: ImpactSettings,
  load: { failed: string[]; truncated: string[] },
): Assessment {
  const row = (id: PressureSource) => impact.bySource.find((r) => r.source === id)!;
  const inRange = (id: PressureSource) => impact.inRange.filter((r) => r.item.source === id);
  const scope = `within ${settings.radiusKm} km`;
  const pressure = pressureTier(impact.score);

  // --- facts (raw evidence, only sources with something to report)
  const facts: Fact[] = [];
  const nearest = (id: PressureSource) => `nearest ${row(id).nearestKm!.toFixed(1)} km`;
  if (row('permit').count) {
    const ha = inRange('permit').reduce((s, r) => s + r.item.areaHa, 0);
    facts.push({
      source: 'permit',
      text: `${plural(row('permit').count, 'other permit')} ${scope} (${Math.round(ha)} ha, ${nearest('permit')})`,
    });
  }
  if (row('clearcut').count) {
    facts.push({
      source: 'clearcut',
      text: `${plural(row('clearcut').count, 'clearcut')} from 2011–2016 ${scope} (${nearest('clearcut')})`,
    });
  }
  if (row('mining').count) {
    facts.push({
      source: 'mining',
      text: `${plural(row('mining').count, 'mining deposit or lease', 'mining deposits or leases')} ${scope} (${nearest('mining')})`,
    });
  }
  if (row('peat').count) {
    facts.push({
      source: 'peat',
      text: `${plural(row('peat').count, 'peat extraction field')} ${scope} (${nearest('peat')})`,
    });
  }
  const species = inRange('species');
  const birds = species.filter((r) => r.item.isBird);
  if (species.length) {
    const years = species.map((r) => r.item.year).filter((y): y is number => y != null);
    facts.push({
      source: 'species',
      text:
        `${plural(species.length, 'protected species', 'protected species')} recorded ${scope}` +
        `${birds.length ? `, ${birds.length} of them birds` : ''}` +
        `${years.length ? ` (latest ${Math.max(...years)})` : ''}`,
    });
  }

  // --- sensitivity: rules, not a blended number
  const reasons: string[] = [];
  let sensitivity: Assessment['sensitivity'] = 'none';
  const layers = focus.properties.conflictLayers ?? [];
  if (focus.properties.status === 'conflict' && layers.length) {
    sensitivity = 'high';
    const names = layers.map((id) => HABITAT_LAYER_BY_ID[id]?.label ?? id).join(', ');
    reasons.push(
      `The permit overlaps ${names}${focus.properties.conflictZoneName ? ` (${focus.properties.conflictZoneName})` : ''}`,
    );
  }
  const closeBirds = birds.filter((r) => r.km <= BIRD_FLAG_KM);
  if (closeBirds.length) {
    sensitivity = 'high';
    reasons.push(
      `${plural(closeBirds.length, 'protected bird species', 'protected bird species')} recorded within ${BIRD_FLAG_KM * 1000} m, a typical eagle-zone distance`,
    );
  }
  if (sensitivity === 'none' && species.length) {
    sensitivity = 'medium';
    reasons.push(`${plural(species.length, 'protected species', 'protected species')} recorded ${scope}`);
  }
  if (sensitivity === 'none') reasons.push('No protected habitat overlap or species record found');

  // --- blind spots, always stated
  const gaps = [
    'Nest sites of the most protected species (eagles, black stork) are hidden from public data',
    'Clearcuts after 2016, stand age and key habitats outside the checked layers are not covered',
    ...(load.failed.length ? [`Could not load: ${load.failed.join(', ')}`] : []),
    ...(load.truncated.length ? [`Only partly loaded: ${load.truncated.join(', ')}`] : []),
  ];

  const daysLeftToDispute = buildTimeline(focus.properties).daysLeftToDispute;
  const action =
    sensitivity === 'high' && pressure !== 'low'
      ? 'Priority: read the notice and the Board’s reason, then check the site.'
      : sensitivity === 'high'
        ? 'Read the notice and the Board’s reason; check the habitat overlap.'
        : pressure === 'high'
          ? 'Check the surrounding cutting on the map; ask whether the area can take more.'
          : sensitivity === 'medium' || pressure === 'medium'
            ? 'Worth a quick look at the notice.'
            : 'Nothing stands out in this screen.';

  return { impact, pressure, sensitivity, sensitivityReasons: reasons, facts, gaps, action, daysLeftToDispute };
}
