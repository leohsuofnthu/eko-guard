import { centroid } from '@turf/turf';

import {
  BIRD_FLAG_KM,
  BIRD_HA_EQ,
  DENSE_SHARE_LAST_6_MONTHS,
  DENSE_SHARE_SINCE_2018,
  FALLBACK_HIGH_SCORE,
  FALLBACK_MEDIUM_SCORE,
  FINAL_FELLING_CODES,
  FRESH_NOTICE_MONTHS,
  LOW_MATURE_FOREST_PERCENTILE,
  MAX_ITEM_HA,
  MIN_TREE_WEIGHT,
  NESTING_RED_MIN_SHARE,
  NESTING_PEAK,
  NESTING_SLIVER_SHARE,
  OPEN_FOR_FULL_WEIGHT,
  PRESSURE_HIGH_PERCENTILE,
  PRESSURE_MEDIUM_PERCENTILE,
  PRESSURE_SOURCE_BY_ID,
  PRESSURE_SOURCES,
  SENSITIVITY_MEDIUM_BIRD_KM,
  SATELLITE_WEIGHT,
  SENSITIVITY_MEDIUM_SPECIES,
  SOURCE_DENSITY_SCALE,
  SPECIES_HA_EQ,
  type ContextFactSource,
  type ImpactSettings,
  type PressureSource,
  type Tier,
} from '../config/accumulatedImpact';
import { HABITAT_LAYER_BY_ID } from '../config/habitatLayers';
import {
  NATIONAL_BASELINE,
  OBSERVED_BASELINE,
  WEIGHTED_BASELINE,
  type NationalBaseline,
} from '../config/nationalBaseline';
import type { PermitFeature } from '../types';
import { buildTimeline } from './riskScorecard';
import type { ContextReading } from './contextLayers';
import type { DesignationReading } from './designationConcentration';
import type { PressureItem } from './pressureLayers';
import type { NoticeOpen, TreeCoverMeta } from './treeCover';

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
  /**
   * 0–100 pressure from cutting, mining and peat only. Species are receptors, so they are
   * scored separately and never added to pressure.
   */
  score: number;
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

/**
 * Per source: density = Σ magnitude × distance weight × age weight × felling weight, divided by
 * the weighted capacity of the circle; sub-score = 100 × (1 − exp(−density / scale)).
 * Pressure score = noisy-or of the non-species sub-scores. Heuristic and uncalibrated.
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
    // A notice is never counted against itself.
    if (item.id && item.id === focus.properties.id) continue;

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
    // Noisy-or over pressures: any can raise the score, none can reach 100 alone.
    if (r.source !== 'species') remaining *= 1 - r.score / 100;
  }
  const score = Math.round(100 * (1 - remaining));
  const totalPoints = [...by.values()].reduce((sum, r) => sum + r.points, 0);

  return {
    score,
    totalPoints,
    bySource: [...by.values()],
    inRange: scored.sort((a, b) => b.points - a.points),
  };
}

/** Percentile of `score` within one sorted set of baseline breakpoints (P0, P10 … P100). */
function percentileInDeciles(d: number[], score: number): number {
  if (score < d[0]) return 0;
  if (score > d[d.length - 1]) return 100;
  const first = d.findIndex((v) => v >= score);
  if (d[first] === score) {
    // Tied with one or more breakpoints: take the middle of the tied range.
    let last = first;
    while (last + 1 < d.length && d[last + 1] === score) last += 1;
    return ((first + last) / 2) * (100 / (d.length - 1));
  }
  const lo = d[first - 1];
  const hi = d[first];
  return (first - 1 + (score - lo) / (hi - lo)) * (100 / (d.length - 1));
}

/**
 * Where this pressure score sits among sampled Estonian forest stands, 0–100, for the same
 * radius and look-back window. Null when no baseline is available.
 */
export function pressurePercentile(
  score: number,
  settings: ImpactSettings,
  b: NationalBaseline | null = NATIONAL_BASELINE,
): number | null {
  if (!b) return null;
  const windows = b.windowsYears;
  const w = windows.reduce((best, x) =>
    Math.abs(x - settings.windowYears) < Math.abs(best - settings.windowYears) ? x : best,
  );
  const radii = b.radiiKm;
  const r = Math.min(Math.max(settings.radiusKm, radii[0]), radii[radii.length - 1]);
  const hiIdx = Math.max(1, radii.findIndex((x) => x >= r));
  const lo = radii[hiIdx - 1];
  const hi = radii[hiIdx];
  const pLo = percentileInDeciles(b.deciles[`${lo}|${w}`], score);
  const pHi = percentileInDeciles(b.deciles[`${hi}|${w}`], score);
  const t = hi === lo ? 0 : (r - lo) / (hi - lo);
  return Math.round(pLo + (pHi - pLo) * t);
}

function pressureTierFor(score: number, percentile: number | null): Tier {
  if (percentile == null) {
    return score >= FALLBACK_HIGH_SCORE ? 'high' : score >= FALLBACK_MEDIUM_SCORE ? 'medium' : 'low';
  }
  return percentile >= PRESSURE_HIGH_PERCENTILE
    ? 'high'
    : percentile >= PRESSURE_MEDIUM_PERCENTILE
      ? 'medium'
      : 'low';
}

/**
 * Re-weights old final-felling notices by what the satellite sees inside their polygon: a notice whose land is still
 * under trees counts for less (regrown, or never cut). Fresh notices, thinning notices, notices without enough clear
 * pixels and every other source are returned unchanged.
 */
export function applyNoticeTreeWeights(items: PressureItem[], notices: NoticeOpen, imageDate: string): PressureItem[] {
  const cutoff = new Date(imageDate);
  cutoff.setMonth(cutoff.getMonth() - FRESH_NOTICE_MONTHS);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  return items.map((it) => {
    if (it.source !== 'permit' || !it.id || !it.date || !it.code || !FINAL_FELLING_CODES.includes(it.code)) return it;
    if (it.date > cutoffIso) return it;
    const stat = notices[it.id];
    if (!stat) return it;
    const w = MIN_TREE_WEIGHT + (1 - MIN_TREE_WEIGHT) * Math.min(1, stat.open / OPEN_FOR_FULL_WEIGHT);
    return { ...it, weight: (it.weight ?? 1) * w };
  });
}

function tierForPercentile(p: number): Tier {
  return p >= PRESSURE_HIGH_PERCENTILE ? 'high' : p >= PRESSURE_MEDIUM_PERCENTILE ? 'medium' : 'low';
}

/** Percentile of `value` in deciles stored per radius ("1", "3", "5"), interpolated between radii. */
function percentileAtRadius(table: Record<string, number[]>, radii: number[], value: number, radiusKm: number): number {
  const r = Math.min(Math.max(radiusKm, radii[0]), radii[radii.length - 1]);
  const hiIdx = Math.max(1, radii.findIndex((x) => x >= r));
  const lo = radii[hiIdx - 1];
  const hi = radii[hiIdx];
  const pLo = percentileInDeciles(table[String(lo)], value);
  const pHi = percentileInDeciles(table[String(hi)], value);
  return Math.round(pLo + (pHi - pLo) * (hi === lo ? 0 : (r - lo) / (hi - lo)));
}

/** What the satellite check says about the circle, rated against Estonian forest when a baseline exists. */
export interface SatelliteReading {
  imageDate: string;
  /** Share of the forest (as of the 2020–23 height survey) that is open land now. */
  openShare: number;
  /** Share of the whole circle that is mature forest now. */
  matureOfCircle: number;
  forestHa: number;
  /** Valid final-felling notices (approved, not yet cut: trees still standing), in ha; null for results made before this existed. */
  pendingFinalHa: number | null;
  /** Of those, ha approved after the image date, which cannot have been cut yet. */
  pendingAfterImageHa: number | null;
  /** Where each sits among sampled Estonian forest circles; null until `pipeline/baseline.py` has been run. */
  openPercentile: number | null;
  maturePercentile: number | null;
}

function readSatellite(tree: TreeCoverMeta, radiusKm: number): SatelliteReading | null {
  const s = tree.sharesByRadiusKm[String(radiusKm)] ?? tree.sharesByRadiusKm['5'];
  if (!s || s.matureOfCircle == null) return null; // results from before this field existed
  // The same ground reads several points differently from one year's imagery to the next (new satellite processing),
  // so a scene is only ranked against a baseline measured on imagery from its own year.
  const b = OBSERVED_BASELINE && OBSERVED_BASELINE.imageryYear === Number(tree.scene.date.slice(0, 4)) ? OBSERVED_BASELINE : null;
  return {
    imageDate: tree.scene.date,
    openShare: s.open,
    matureOfCircle: s.matureOfCircle,
    forestHa: s.forestHa,
    pendingFinalHa: s.pendingFinalHa ?? null,
    pendingAfterImageHa: s.pendingFinalAfterImageHa ?? null,
    openPercentile: b ? percentileAtRadius(b.open, b.radiiKm, s.open, radiusKm) : null,
    maturePercentile: b ? percentileAtRadius(b.matureOfCircle, b.radiiKm, s.matureOfCircle, radiusKm) : null,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface Fact {
  source: PressureSource | ContextFactSource;
  text: string;
}

export interface Assessment {
  impact: AccumulatedImpact;
  pressure: Tier;
  /** Share of sampled Estonian forest stands with less surrounding pressure; null without a baseline. */
  pressurePercentile: number | null;
  /** 'notices' = approvals and records only; 'notices+satellite' = averaged with how much forest is open now. */
  pressureBasis: 'notices' | 'notices+satellite';
  /** The notices-only percentile, kept so the popup can show both parts. */
  noticePercentile: number | null;
  satellite: SatelliteReading | null;
  /** 'none' means no public record — not "safe": the most protected species are hidden. */
  sensitivity: Tier | 'none';
  sensitivityReasons: string[];
  facts: Fact[];
  gaps: string[];
  action: string;
  daysLeftToDispute: number | null;
}

/** True when the notice's validity window includes part of the 15 April to 15 July nesting peak; null without dates. */
export function crossesNestingPeak(startMs: number | undefined, endMs: number | undefined): boolean | null {
  if (startMs == null || endMs == null || endMs < startMs) return null;
  const [fm, fd] = NESTING_PEAK.from;
  const [tm, td] = NESTING_PEAK.to;
  for (let y = new Date(startMs).getUTCFullYear(); y <= new Date(endMs).getUTCFullYear(); y++) {
    if (startMs <= Date.UTC(y, tm, td, 23, 59, 59) && endMs >= Date.UTC(y, fm, fd)) return true;
  }
  return false;
}

/** Notices in the register run two years (728–730 days); archived ones carry no end date, so count two years from approval. */
const NOTICE_VALID_MS = 730 * 24 * 3600 * 1000;

/** Which nesting seasons (15 Apr–15 Jul) a notice covers, for the Layers menu. `assumed` when the end date was not published. */
export function nestingSeasonFor(p: { approvedAtMs?: number; validUntilMs?: number; approvedAt?: string; validUntil?: string }) {
  const assumed = p.validUntilMs == null && p.approvedAtMs != null;
  const untilMs = p.validUntilMs ?? (p.approvedAtMs != null ? p.approvedAtMs + NOTICE_VALID_MS : undefined);
  const years: number[] = [];
  if (p.approvedAtMs != null && untilMs != null) {
    for (let y = new Date(p.approvedAtMs).getUTCFullYear(); y <= new Date(untilMs).getUTCFullYear(); y++) {
      if (crossesNestingPeak(Math.max(p.approvedAtMs, Date.UTC(y, 0, 1)), Math.min(untilMs, Date.UTC(y, 11, 31)))) years.push(y);
    }
  }
  return { applies: crossesNestingPeak(p.approvedAtMs, untilMs), years, from: p.approvedAt, until: assumed ? undefined : p.validUntil, assumed };
}

/** Turns the numbers into tiers, plain-language facts, blind spots and a suggested next step. */
export function assessImpact(
  focus: PermitFeature,
  impact: AccumulatedImpact,
  settings: ImpactSettings,
  load: { failed: string[]; truncated: string[] },
  tree: TreeCoverMeta | null = null,
  /** True when the notice items were re-weighted by applyNoticeTreeWeights, so the matching baseline is used. */
  weighted = false,
  /** Nesting peace, roads and water; null until they have loaded. */
  context: ContextReading | null = null,
  /** Notice concentration inside the designated areas the permit overlaps; null when not computed. */
  designations: DesignationReading | null = null,
): Assessment {
  const row = (id: PressureSource) => impact.bySource.find((r) => r.source === id)!;
  const inRange = (id: PressureSource) => impact.inRange.filter((r) => r.item.source === id);
  const scope = `within ${settings.radiusKm} km`;
  const noticePercentile = pressurePercentile(impact.score, settings, weighted ? WEIGHTED_BASELINE : NATIONAL_BASELINE);
  const satellite = tree ? readSatellite(tree, settings.radiusKm) : null;
  let percentile = noticePercentile;
  let pressure = pressureTierFor(impact.score, noticePercentile);
  let pressureBasis: Assessment['pressureBasis'] = 'notices';
  // "Now" beats "approved": many notices with the trees still standing lowers the tier, open land raises it.
  if (satellite?.openPercentile != null && noticePercentile != null) {
    percentile = Math.round(noticePercentile * (1 - SATELLITE_WEIGHT) + satellite.openPercentile * SATELLITE_WEIGHT);
    pressure = tierForPercentile(percentile);
    pressureBasis = 'notices+satellite';
  }
  const circleHa = Math.PI * settings.radiusKm ** 2 * 100;
  const footprint = (id: PressureSource) => {
    const ha = inRange(id).reduce((s, r) => s + r.item.areaHa, 0);
    return ` (${Math.round(ha)} ha, up to ${Math.min(100, Math.round((100 * ha) / circleHa))}% of the circle)`;
  };

  // --- facts (raw evidence, only sources with something to report)
  const facts: Fact[] = [];
  const nearest = (id: PressureSource) => `nearest ${row(id).nearestKm!.toFixed(1)} km`;
  if (row('permit').count) {
    const ha = inRange('permit').reduce((s, r) => s + r.item.areaHa, 0);
    const circleHa = Math.PI * settings.radiusKm ** 2 * 100;
    // Notices can overlap the same land and edge notices count whole, so this is an upper-end figure.
    const share = Math.round((100 * ha) / circleHa);
    facts.push({
      source: 'permit',
      text:
        `${plural(row('permit').count, 'forest notice')} since 2018 ${scope} ` +
        `(${Math.round(ha)} ha, up to ${share}% of the circle, ${nearest('permit')})`,
    });
  }
  if (satellite?.pendingFinalHa != null && satellite.forestHa > 0) {
    const pending = satellite.pendingFinalHa;
    const after = satellite.pendingAfterImageHa ?? 0;
    const potential = satellite.openShare + pending / satellite.forestHa;
    facts.push({
      source: 'permit',
      text:
        `${Math.round(pending)} ha under valid final-felling notices still has trees` +
        `${after > 0 ? ` (${Math.round(after)} ha of it approved after the image, so not cuttable yet)` : ''}. ` +
        `Open now ${Math.round(satellite.openShare * 100)}% plus this = ${Math.round(potential * 100)}% of the forest potentially open`,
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
      text: `${plural(row('mining').count, 'mining deposit or lease', 'mining deposits or leases')} ${scope}${footprint('mining')}, ${nearest('mining')}`,
    });
  }
  if (row('peat').count) {
    facts.push({
      source: 'peat',
      text: `${plural(row('peat').count, 'peat extraction field')} ${scope}${footprint('peat')}, ${nearest('peat')}`,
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

  if (context) {
    const pctOf = (x: number) => Math.round(x * 100);
    const nest = context.nesting;
    const red = nest && nest.redShare >= NESTING_SLIVER_SHARE ? nest.redShare : 0;
    const yellow = nest && nest.yellowShare >= NESTING_SLIVER_SHARE ? nest.yellowShare : 0;
    const inProtected = !!nest && nest.protectedShare >= NESTING_SLIVER_SHARE && nest.protectedShare >= 0.9 * nest.redShare;
    if (yellow) {
      facts.push({
        source: 'nesting',
        text: `${pctOf(yellow)}% of the permit lies in yellow nesting-peace stands (context only, it does not change the tier)`,
      });
    }
    // The Board's own words beat the calendar: show the nesting condition it set, or say that it set none.
    const p = focus.properties;
    if (context.decision.loaded) {
      const cond = context.decision.condition;
      if (cond?.kind === 'specific') {
        facts.push({ source: 'nesting', text: `Decision text sets a nesting condition: “${cond.text}”` });
      } else if (red && !inProtected && crossesNestingPeak(p.approvedAtMs, p.validUntilMs)) {
        facts.push({
          source: 'nesting',
          text:
            'The notice is valid across 15 Apr to 15 Jul and the permit lies in red nesting-peace stands, but the decision text ' +
            (cond ? 'only quotes the general nesting-protection law, not a condition on this felling' : 'sets no nesting condition'),
        });
      }
    }
    if (context.roads) {
      const r = context.roads;
      const where = r.touchesPermit
        ? 'a road touches the permit'
        : r.nearestM != null
          ? `nearest road ${r.nearestM} m from the permit centre`
          : '';
      facts.push({
        source: 'roads',
        text: r.segments
          ? `${plural(r.segments, 'road or track segment')} ${scope}, up to ${r.km.toFixed(1)} km (${r.kmPerKm2.toFixed(1)} km per km²)${where ? `; ${where}` : ''}`
          : `No mapped road or track ${scope}${where ? `; ${where}` : ''}`,
      });
    }
    const os = context.oldStands;
    if (os && os.conifer100 >= 0.1) {
      facts.push({
        source: 'oldstands',
        text:
          `${pctOf(os.conifer100)}% of the permit lies on pine or spruce stands aged 100 or more years` +
          `${os.conifer150 >= 0.1 ? ` (${pctOf(os.conifer150)}% aged 150+)` : ''}` +
          ` (register snapshot Jan 2025; context only, it does not change the tier)${os.capped ? '; stand download capped, share may be higher' : ''}`,
      });
    }
    if (context.seashore?.zones.length) {
      facts.push({ source: 'seashore', text: `Within 500 m of: ${context.seashore.zones.join(', ')} (context only, it does not change the tier)` });
    }
    if (context.water) {
      const w = context.water;
      const parts = [
        w.shoreShare >= NESTING_SLIVER_SHARE ? `${pctOf(w.shoreShare)}% in a shore restriction zone` : '',
        w.waterShare >= NESTING_SLIVER_SHARE ? `${pctOf(w.waterShare)}% in a water protection zone` : '',
      ].filter(Boolean);
      if (parts.length) facts.push({ source: 'water', text: `Water: ${parts.join(', ')} of the permit area` });
    }
  }

  let denseZone: string | null = null; // the first designated area with dense approvals, for the suggested action
  for (const d of designations?.zones ?? []) {
    if (d.share2018 < 0.01) continue; // nothing to report: a 0% line would only add noise
    const pct = (x: number) => Math.round(x * 100);
    const dense = d.share2018 >= DENSE_SHARE_SINCE_2018 || d.share6m >= DENSE_SHARE_LAST_6_MONTHS;
    if (dense && !denseZone) denseZone = d.name;
    facts.push({
      source: 'designation',
      text:
        `${dense ? 'Dense approvals: ' : ''}${d.name} (${Math.round(d.zoneHa)} ha): notices since 2018 cover up to ${pct(d.share2018)}% ` +
        `(${Math.round(d.ha2018)} ha), ${pct(d.share6m)}% in the last 6 months` +
        `${d.n90 ? `, ${plural(d.n90, 'notice')} approved in the last 90 days` : ''}` +
        (dense
          ? `. Pattern label only, no tier change${pressure === 'low' ? '; pressure reads Typical against Estonian notices, but this area is dense' : ''}`
          : ''),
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
  if (sensitivity === 'none') {
    const nearBirds = birds.filter((r) => r.km <= SENSITIVITY_MEDIUM_BIRD_KM);
    if (nearBirds.length) {
      sensitivity = 'medium';
      reasons.push(
        `${plural(nearBirds.length, 'protected bird species', 'protected bird species')} recorded within ${SENSITIVITY_MEDIUM_BIRD_KM} km`,
      );
    } else if (species.length >= SENSITIVITY_MEDIUM_SPECIES) {
      sensitivity = 'medium';
      reasons.push(`${plural(species.length, 'protected species', 'protected species')} recorded ${scope}`);
    }
  }
  // Little mature forest left around the permit makes the same cut matter more.
  if (satellite?.maturePercentile != null && satellite.maturePercentile <= LOW_MATURE_FOREST_PERCENTILE) {
    sensitivity = sensitivity === 'none' ? 'medium' : 'high';
    reasons.push(
      `Only ${Math.round(satellite.matureOfCircle * 100)}% of the circle is mature forest now, less than in ${100 - satellite.maturePercentile}% of sampled felling-notice circles`,
    );
  }
  if (context?.nesting) {
    const { redShare, protectedShare } = context.nesting;
    // Stands inside a protected area are always red, so there the colour repeats the habitat overlap and adds nothing.
    const repeats = protectedShare >= NESTING_SLIVER_SHARE && protectedShare >= 0.9 * redShare;
    // Red elsewhere is Medium at most: red covers a tenth of the notice in about 1 of 4 notices, so it cannot carry High.
    // Yellow is a fact only (see above).
    if (redShare >= NESTING_RED_MIN_SHARE && !repeats) {
      if (sensitivity === 'none') sensitivity = 'medium';
      reasons.push(
        `${Math.round(redShare * 100)}% of the permit lies in red nesting-peace stands, the register's highest nesting class. ` +
          'About 1 in 4 notices has this, so it is a weak signal on its own',
      );
    }
  }
  if (sensitivity === 'none') reasons.push('No protected habitat overlap and few or no species records');

  // --- blind spots, always stated
  const gaps = [
    'Nest sites of the most protected species (eagles, black stork) are hidden from public data',
    'Notices show intent, not proof of felling; suspended or annulled notices are not in public data',
    'Stand age and key habitats outside the checked layers are not covered',
    ...(context?.nesting
      ? ['Nesting-peace colour is calculated from site type and stand age, not from observed nests, and is only as current as the stand inventory']
      : []),
    ...(context?.nesting && context.nesting.staleShare >= NESTING_SLIVER_SHARE
      ? [`Nesting colour was not used for ${Math.round(context.nesting.staleShare * 100)}% of the permit: those stands were inventoried after the notice, so the colour describes the stand after cutting`]
      : []),
    ...(designations?.tooLarge.length
      ? [`Notice concentration was not measured for ${designations.tooLarge.join(', ')}: the area reaches beyond what is loaded around the permit`]
      : []),
    ...(context?.roads ? ['New forest roads, landings and temporary road restrictions are not in public data'] : []),
    ...(load.failed.length || context?.failed.length
      ? [`Could not load: ${[...load.failed, ...(context?.failed ?? [])].join(', ')}`]
      : []),
    ...(load.truncated.length || context?.truncated.length
      ? [`Only partly loaded: ${[...load.truncated, ...(context?.truncated ?? [])].join(', ')}`]
      : []),
  ];

  const daysLeftToDispute = buildTimeline(focus.properties).daysLeftToDispute;
  const baseAction =
    sensitivity === 'high' && pressure !== 'low'
      ? 'Priority: read the notice and the Board’s reason, then check the site.'
      : sensitivity === 'high'
        ? 'Read the notice and the Board’s reason; check the habitat overlap.'
        : pressure === 'high'
          ? 'Check the surrounding cutting on the map; ask whether the area can take more.'
          : sensitivity === 'medium' || pressure === 'medium'
            ? 'Worth a quick look at the notice.'
            : null;
  // A designated area already dense with notices is said in every case, so it is not lost behind a stronger action.
  const action = denseZone
    ? `${baseAction ?? 'Look at the notices around it.'} ${denseZone} is already dense with notices, even where pressure reads typical.`
    : (baseAction ?? 'Nothing stands out in this screen.');

  return {
    impact,
    pressure,
    pressurePercentile: percentile,
    pressureBasis,
    noticePercentile,
    satellite,
    sensitivity,
    sensitivityReasons: reasons,
    facts,
    gaps,
    action,
    daysLeftToDispute,
  };
}
