import {
  area,
  bbox as turfBbox,
  booleanIntersects,
  buffer,
  centroid,
  featureCollection,
  intersect,
  length as turfLength,
  nearestPointOnLine,
} from '@turf/turf';
import type { Feature, Geometry, LineString, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { useEffect, useMemo, useState } from 'react';

import { fetchRadiusFor } from '../config/accumulatedImpact';
import type { PermitFeature } from '../types';
import { bboxParam } from './pressureLayers';
import { clipToBox, fetchPermitDecisionReason } from './spatialEngine';

type Props = Record<string, unknown>;
export type ContextFeature = Feature<Geometry, Props>;

/** The nesting-peace matrix has thousands of stands per km², so it is only fetched this close to the permit. */
export const NESTING_BOX_MAX_KM = 2;

interface Spec {
  name: string;
  typeName: string;
  props: string;
  count: number;
  /** Extra CQL filter. GeoServer cannot combine it with the bbox parameter, so the box is then written into the filter. */
  cql?: string;
}

const SPECS = {
  nesting: { name: 'Nesting-peace matrix', typeName: 'metsaregister:pesitsusrahu_maatriks', props: 'shape,varv,kaitseala,invent_kp', count: 3000 },
  roads: { name: 'Roads (ETAK)', typeName: 'etak:e_501_tee_j', props: 'shape,tyyp_tekst,teekate_tekst', count: 5000 },
  shore: {
    name: 'Shore restriction zones',
    typeName: 'kitsendused:metsakas_kpois_RANNA_VOI_KALDA_PIIRANGUVOOND',
    props: 'shape,kood',
    count: 500,
  },
  oldStands: {
    name: 'Old conifer stands',
    typeName: 'metsaregister:eraldis',
    props: 'shape,keskm_vanus,peapuuliik_kood',
    count: 800,
    cql: "keskm_vanus>=100 AND peapuuliik_kood IN ('MA','KU')",
  },
  seaBan: { name: 'Sea-shore building-ban zone', typeName: 'kmanahtused:kma_avalik_veekogu_224_3017', props: 'shape,klass', count: 40 },
  seaRestriction: { name: 'Sea-shore restriction zone', typeName: 'kmanahtused:kma_avalik_veekogu_224_3016', props: 'shape,klass', count: 40 },
  seaWater: { name: 'Sea-shore water-protection zone', typeName: 'kmanahtused:kma_avalik_veekogu_224_3018', props: 'shape,klass', count: 40 },
  water: {
    name: 'Water protection zones',
    typeName: 'kitsendused:metsakas_kpois_RANNA_VOI_KALDA_VEEKAITSEVOOND',
    props: 'shape,kood',
    count: 500,
  },
  // Score v6: signals that tell contested notices apart (see docs/scoring.md, "How the v6 reasons were chosen").
  keyHabitats: { name: 'Key habitats', typeName: 'eelis:kr_vep', props: 'shape', count: 300 },
  rmkSites: { name: 'RMK recreation sites', typeName: 'huvipunkt:rmk_kylastustaristu', props: 'shape,nimi', count: 300 },
  rmkTrails: { name: 'RMK hiking trails', typeName: 'huvipunkt:rmk_matkarada_j', props: 'shape,nimi', count: 200 },
  healthTrails: { name: 'Health trails', typeName: 'huvipunkt:eestiterviserada_j', props: 'shape,nimi', count: 200 },
  planRecreation: { name: 'Recreation areas in general plans', typeName: 'planeeringud:yld_plan_puhke', props: 'shape', count: 200 },
  greenNetwork: { name: 'Green network in general plans', typeName: 'planeeringud:yld_plan_rohev', props: 'shape,kihi_nimi', count: 400 },
  // One request gives both the count (numberMatched, used by the rank) and up to `count` footprints to draw.
  buildings: { name: 'Buildings (ETAK)', typeName: 'etak:e_401_hoone_ka', props: 'shape', count: 1500 },
  towns: { name: 'Towns and villages (dense settlement)', typeName: 'planeeringud:ehak_tiheasustus', props: 'shape,nimi', count: 50 },
  planSettlement: { name: 'Settlement areas in general plans', typeName: 'planeeringud:yld_plan_tiheasustus', props: 'shape', count: 100 },
  landscape: { name: 'Valuable landscapes in general plans', typeName: 'planeeringud:yld_plan_vaartmaastik', props: 'shape,kihi_nimi', count: 100 },
} satisfies Record<string, Spec>;

/** Half the side of the square in which buildings are counted (so "within about 500 m" of the permit's centre). */
export const BUILDINGS_HALF_KM = 0.5;
/** How far recreation sites and trails, and key habitats, are looked for. */
export const RECREATION_KM = 1;
export const PLAN_RECREATION_KM = 0.3;
export const KEY_HABITAT_KM = 0.2;
/** v7: a town, village or planned settlement area this close counts as "near a settlement"; a valuable landscape this close counts as inside it. */
export const SETTLEMENT_KM = 1;
export const LANDSCAPE_KM = 0.1;

export interface ContextData {
  /** Red and yellow stands only. White stands are neither drawn nor counted. */
  nesting: ContextFeature[];
  roads: ContextFeature[];
  /** Shore restriction and water protection zones, tagged with `zone`: 'shore' | 'water'. */
  water: ContextFeature[];
  /** Pine and spruce stands aged 100+ years (Metsaregister stand layer, January 2025 snapshot). */
  oldStands: ContextFeature[];
  /** Sea-shore zones, tagged with `zone`: the zone's name. */
  seashore: ContextFeature[];
  /** Registered key habitats (VEP) near the permit. Absent when not fetched (older callers, tests). */
  keyHabitats?: ContextFeature[];
  /** RMK sites, RMK hiking trails, health trails and general-plan recreation areas, tagged with `kind`. */
  recreation?: ContextFeature[];
  /** General-plan green network areas near the permit. */
  greenNetwork?: ContextFeature[];
  /** v7: towns and villages (EHAK dense settlement) and general-plan settlement areas, tagged with `kind`. */
  settlements?: ContextFeature[];
  /** v7: general-plan valuable landscapes. */
  landscapes?: ContextFeature[];
  /** Buildings counted within about 500 m of the permit's centre; null when the count failed. */
  buildings?: number | null;
  /** Their footprints, for the map (capped; the count above is the full number). */
  homes?: ContextFeature[];
  /** Layers that failed to load. */
  failed: string[];
  /** Layers where more features matched than we downloaded. */
  truncated: string[];
}

async function getFeatures(
  spec: Spec,
  lon: number,
  lat: number,
  boxKm: number,
  signal: AbortSignal,
): Promise<{ features: ContextFeature[]; truncated: boolean; matched: number }> {
  const box = bboxParam(lon, lat, boxKm);
  const filter = spec.cql ? `&cql_filter=${encodeURIComponent(`BBOX(shape,${box.replace(/,EPSG:4326$/, ",'EPSG:4326'")}) AND ${spec.cql}`)}` : `&bbox=${box}`;
  const url =
    `/api/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature` +
    `&typeNames=${encodeURIComponent(spec.typeName)}` +
    `&outputFormat=application/json&srsName=EPSG:4326` +
    `&count=${spec.count}${filter}&propertyName=${spec.props}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${spec.name}: HTTP ${res.status}`);
  const json = (await res.json()) as { features?: ContextFeature[]; numberMatched?: number };
  const features = (json.features ?? []).filter((f) => f.geometry);
  const matched = typeof json.numberMatched === 'number' ? json.numberMatched : features.length;
  return { features, truncated: matched > features.length, matched };
}

export async function fetchContext(
  lon: number,
  lat: number,
  boxKm: number,
  signal: AbortSignal,
): Promise<ContextData> {
  const nestingBox = Math.min(boxKm, NESTING_BOX_MAX_KM);
  // The score measures fixed distances from the permit; the map draws the green network and trails across the whole
  // radius, so those are fetched for at least the scoring box. Key habitats only matter within 200 m.
  const recBox = Math.max(boxKm, RECREATION_KM + 0.3);
  const [keyHabitats, rmkSites, rmkTrails, healthTrails, planRecreation, greenNetwork, buildings, towns, planSettlement, landscape] = await Promise.allSettled([
    getFeatures(SPECS.keyHabitats, lon, lat, KEY_HABITAT_KM + 0.3, signal),
    getFeatures(SPECS.rmkSites, lon, lat, recBox, signal),
    getFeatures(SPECS.rmkTrails, lon, lat, recBox, signal),
    getFeatures(SPECS.healthTrails, lon, lat, recBox, signal),
    getFeatures(SPECS.planRecreation, lon, lat, recBox, signal),
    getFeatures(SPECS.greenNetwork, lon, lat, boxKm, signal),
    getFeatures(SPECS.buildings, lon, lat, BUILDINGS_HALF_KM, signal),
    getFeatures(SPECS.towns, lon, lat, SETTLEMENT_KM + 0.3, signal),
    getFeatures(SPECS.planSettlement, lon, lat, SETTLEMENT_KM + 0.3, signal),
    getFeatures(SPECS.landscape, lon, lat, LANDSCAPE_KM + 0.3, signal),
  ]);
  const [nesting, roads, shore, water, oldStands, seaBan, seaRestriction, seaWater] = await Promise.allSettled([
    getFeatures(SPECS.nesting, lon, lat, nestingBox, signal),
    getFeatures(SPECS.roads, lon, lat, boxKm, signal),
    getFeatures(SPECS.shore, lon, lat, boxKm, signal),
    getFeatures(SPECS.water, lon, lat, boxKm, signal),
    getFeatures(SPECS.oldStands, lon, lat, nestingBox, signal),
    getFeatures(SPECS.seaBan, lon, lat, boxKm, signal),
    getFeatures(SPECS.seaRestriction, lon, lat, boxKm, signal),
    getFeatures(SPECS.seaWater, lon, lat, boxKm, signal),
  ]);
  const data: ContextData = { nesting: [], roads: [], water: [], oldStands: [], seashore: [], failed: [], truncated: [] };
  const take = (r: PromiseSettledResult<{ features: ContextFeature[]; truncated: boolean }>, spec: Spec) => {
    if (r.status === 'rejected') {
      data.failed.push(spec.name);
      return [];
    }
    if (r.value.truncated) data.truncated.push(spec.name);
    return r.value.features;
  };
  data.nesting = take(nesting, SPECS.nesting).filter((f) => f.properties?.varv === 'punane' || f.properties?.varv === 'kollane');
  data.roads = take(roads, SPECS.roads);
  data.water = [
    ...take(shore, SPECS.shore).map((f) => ({ ...f, properties: { ...f.properties, zone: 'shore' } })),
    ...take(water, SPECS.water).map((f) => ({ ...f, properties: { ...f.properties, zone: 'water' } })),
  ];
  data.oldStands = take(oldStands, SPECS.oldStands);
  data.seashore = [
    ...take(seaBan, SPECS.seaBan).map((f) => ({ ...f, properties: { ...f.properties, zone: SPECS.seaBan.name } })),
    ...take(seaRestriction, SPECS.seaRestriction).map((f) => ({ ...f, properties: { ...f.properties, zone: SPECS.seaRestriction.name } })),
    ...take(seaWater, SPECS.seaWater).map((f) => ({ ...f, properties: { ...f.properties, zone: SPECS.seaWater.name } })),
  ];
  data.keyHabitats = take(keyHabitats, SPECS.keyHabitats);
  const tag = (feats: ContextFeature[], kind: string) => feats.map((f) => ({ ...f, properties: { ...f.properties, kind } }));
  data.recreation = [
    ...tag(take(rmkSites, SPECS.rmkSites), 'RMK recreation site'),
    ...tag(take(rmkTrails, SPECS.rmkTrails), 'RMK hiking trail'),
    ...tag(take(healthTrails, SPECS.healthTrails), 'health trail'),
    ...tag(take(planRecreation, SPECS.planRecreation), 'recreation area in the general plan'),
  ];
  data.greenNetwork = take(greenNetwork, SPECS.greenNetwork);
  data.settlements = [
    ...tag(take(towns, SPECS.towns), 'town or village'),
    ...tag(take(planSettlement, SPECS.planSettlement), 'settlement area in the general plan'),
  ];
  data.landscapes = take(landscape, SPECS.landscape);
  if (buildings.status === 'rejected') {
    data.failed.push(SPECS.buildings.name);
    data.buildings = null;
    data.homes = [];
  } else {
    data.buildings = buildings.value.matched;
    data.homes = buildings.value.features;
    if (buildings.value.truncated) data.truncated.push(SPECS.buildings.name);
  }
  return data;
}

export type ContextState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: ContextData };

/** Cached per permit and box size, like the pressure layers. */
const cache = new Map<string, ContextData>();

export function useContextLayers(focus: PermitFeature | null, radiusKm: number): ContextState {
  const id = focus?.properties.id ?? null;
  const boxKm = fetchRadiusFor(radiusKm);
  const key = id ? `${id}|${boxKm}` : '';
  const [loaded, setLoaded] = useState<{ key: string; data: ContextData } | null>(null);
  const cached = key ? cache.get(key) : undefined;

  useEffect(() => {
    if (!focus || !key || cache.has(key)) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    const [lon, lat] = centroid(focus).geometry.coordinates;
    fetchContext(lon, lat, boxKm, ctrl.signal)
      .then((data) => {
        // Not cached when everything failed, so reselecting the permit retries.
        if (data.failed.length < Object.keys(SPECS).length) cache.set(key, data);
        if (!ctrl.signal.aborted) setLoaded({ key, data });
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [focus, key, boxKm]);

  // The same object while the data is the same: a new one on every render made every memo below recompute the geometry.
  const data = !id ? undefined : (cached ?? (loaded?.key === key ? loaded.data : undefined));
  return useMemo(
    () => (!id ? { status: 'idle' } : data ? { status: 'ready', data } : { status: 'loading' }),
    [id, data],
  );
}

// ---------------------------------------------------------------- readings used by the assessment

export interface NestingReading {
  /** Share of the permit's area (0 to 1). */
  redShare: number;
  yellowShare: number;
  /** Share of the permit's area in red or yellow stands that lie inside a protected area (all stands there are red). */
  protectedShare: number;
  /** Share of the permit's area in stands inventoried after the notice was approved. Their colour describes the stand after cutting, so it is not used. */
  staleShare: number;
}

/** What the Board's decision text says about nesting. `loaded` is false until the text has been fetched. */
export interface DecisionReading {
  loaded: boolean;
  /** What the decision says about nesting; null when nothing. */
  condition: NestingCondition | null;
}
export interface RoadReading {
  segments: number;
  /** Total length of road segments that come within the radius. A segment counts whole, so this is an upper-end figure. */
  km: number;
  kmPerKm2: number;
  /** Distance from the permit centre to the nearest road, in metres. */
  nearestM: number | null;
  touchesPermit: boolean;
}
export interface WaterReading {
  shoreShare: number;
  waterShare: number;
}
export interface OldStandReading {
  /** Share of the permit's area on pine or spruce stands aged 100+ (0 to 1), and on those aged 150+. */
  conifer100: number;
  conifer150: number;
  /** True when the stand download hit its cap, so the shares may be too low. */
  capped: boolean;
}
export interface ShoreReading {
  /** Names of the sea-shore zones within 500 m of the permit (0 m when it lies inside). */
  zones: string[];
}
export interface PeopleReading {
  /** Buildings within about 500 m of the permit's centre (a 1 km square). Today's count, not the count at approval. */
  buildings: number;
}
export interface RecreationReading {
  /** What lies near: "RMK hiking trail: Name", "health trail", "recreation area in the general plan". */
  near: string[];
}
export interface KeyHabitatReading {
  /** A registered key habitat within 200 m of the permit. */
  near: boolean;
  /** The permit overlaps one (that already counts through the habitat-overlap rule). */
  overlaps: boolean;
}
export interface GreenNetworkReading {
  /** The permit's centre lies in a general-plan green network area. Plans do not cover every municipality. */
  inside: boolean;
}
export interface SettlementReading {
  /** Towns and villages within 1 km by name, or "settlement area in the general plan". Empty when none. */
  near: string[];
}
export interface LandscapeReading {
  /** A valuable landscape of the general plan lies within 100 m of the permit. Not every plan marks them. */
  inside: boolean;
}
export interface ContextReading {
  /** null when the layer failed to load. */
  nesting: NestingReading | null;
  roads: RoadReading | null;
  water: WaterReading | null;
  /** null when the layer failed to load. */
  oldStands?: OldStandReading | null;
  seashore?: ShoreReading | null;
  /** v6 signals: undefined when not fetched, null when the layer failed to load. */
  people?: PeopleReading | null;
  recreation?: RecreationReading | null;
  keyHabitat?: KeyHabitatReading | null;
  greenNetwork?: GreenNetworkReading | null;
  /** v7 signals, same convention. */
  settlement?: SettlementReading | null;
  landscape?: LandscapeReading | null;
  failed: string[];
  truncated: string[];
  decision: DecisionReading;
}

type PermitPoly = Feature<Polygon | MultiPolygon>;

/**
 * A feature's bounding box, computed once and remembered. The readings below ask for every nearby stand's box once per
 * share (red, yellow, old stands, water, ...), and the map layer filter asks again: a permit with a few thousand
 * stands spent about 3 s on this per click, and again after each radius change. The data objects stay the same
 * between those calls, so the cache hits.
 */
const boxCache = new WeakMap<object, [number, number, number, number]>();
export function bboxOf(f: Feature): [number, number, number, number] {
  let b = boxCache.get(f);
  if (!b) {
    b = turfBbox(f) as [number, number, number, number];
    boxCache.set(f, b);
  }
  return b;
}

function overlapShare(permit: PermitFeature, feats: ContextFeature[]): number {
  const permitArea = area(permit);
  if (permitArea <= 0) return 0;
  const pb = turfBbox(permit);
  let overlap = 0;
  for (const f of feats) {
    if (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon') continue;
    const b = bboxOf(f);
    if (b[0] > pb[2] || b[2] < pb[0] || b[1] > pb[3] || b[3] < pb[1]) continue;
    // Shore and water zones follow whole coastlines and rivers: intersecting the permit with the full outline took
    // ~1.5 s per permit. Clip to the permit's box first (same as the protected-area check); fall back to the full shape.
    const pad = 1e-6;
    let part: Feature | null = f;
    try {
      part = clipToBox(f, [pb[0] - pad, pb[1] - pad, pb[2] + pad, pb[3] + pad]);
    } catch {
      part = f;
    }
    if (!part) continue;
    try {
      const x = intersect(featureCollection([permit as PermitPoly, part as PermitPoly]));
      if (x) overlap += area(x);
    } catch {
      try {
        const x = intersect(featureCollection([permit as PermitPoly, f as PermitPoly]));
        if (x) overlap += area(x);
      } catch {
        /* a malformed polygon just does not count */
      }
    }
  }
  return Math.min(1, overlap / permitArea);
}

export function readContext(
  focus: PermitFeature,
  data: ContextData,
  radiusKm: number,
  decisionText: string | null | undefined = undefined,
): ContextReading {
  const failed = new Set(data.failed);
  const approvedAt = focus.properties.approvedAtMs;
  const isStale = (f: ContextFeature) => {
    const inv = Date.parse(String(f.properties?.invent_kp ?? '').slice(0, 10));
    return approvedAt != null && Number.isFinite(inv) && inv > approvedAt;
  };
  const fresh = data.nesting.filter((f) => !isStale(f));
  const nesting: NestingReading | null = failed.has(SPECS.nesting.name)
    ? null
    : {
        redShare: overlapShare(focus, fresh.filter((f) => f.properties?.varv === 'punane')),
        yellowShare: overlapShare(focus, fresh.filter((f) => f.properties?.varv === 'kollane')),
        protectedShare: overlapShare(focus, fresh.filter((f) => f.properties?.kaitseala != null)),
        staleShare: overlapShare(focus, data.nesting.filter(isStale)),
      };

  let roads: RoadReading | null = null;
  if (!failed.has(SPECS.roads.name)) {
    const centre = centroid(focus);
    const pb = turfBbox(focus);
    let km = 0;
    let segments = 0;
    let nearestKm: number | null = null;
    let touchesPermit = false;
    for (const f of data.roads) {
      if (f.geometry.type !== 'LineString' && f.geometry.type !== 'MultiLineString') continue;
      const line = f as Feature<LineString | MultiLineString>;
      const dist = nearestPointOnLine(line, centre).properties.dist;
      if (dist == null) continue;
      if (nearestKm == null || dist < nearestKm) nearestKm = dist;
      if (dist <= radiusKm) {
        segments += 1;
        km += turfLength(line);
      }
      if (!touchesPermit) {
        const b = bboxOf(f);
        const overlaps = !(b[0] > pb[2] || b[2] < pb[0] || b[1] > pb[3] || b[3] < pb[1]);
        if (overlaps && booleanIntersects(line, focus)) touchesPermit = true;
      }
    }
    roads = {
      segments,
      km,
      kmPerKm2: km / (Math.PI * radiusKm ** 2),
      nearestM: nearestKm == null ? null : Math.round(nearestKm * 1000),
      touchesPermit,
    };
  }

  const waterFailed = failed.has(SPECS.shore.name) || failed.has(SPECS.water.name);
  const water: WaterReading | null = waterFailed
    ? null
    : {
        shoreShare: overlapShare(focus, data.water.filter((f) => f.properties?.zone === 'shore')),
        waterShare: overlapShare(focus, data.water.filter((f) => f.properties?.zone === 'water')),
      };

  const oldStands: OldStandReading | null = failed.has(SPECS.oldStands.name)
    ? null
    : {
        conifer100: overlapShare(focus, data.oldStands),
        conifer150: overlapShare(focus, data.oldStands.filter((f) => Number(f.properties?.keskm_vanus ?? 0) >= 150)),
        capped: data.truncated.includes(SPECS.oldStands.name),
      };

  const seaFailed = [SPECS.seaBan.name, SPECS.seaRestriction.name, SPECS.seaWater.name].some((n) => failed.has(n));
  let seashore: ShoreReading | null = null;
  if (!seaFailed) {
    const near = buffer(focus as PermitPoly, 0.5, { units: 'kilometers' });
    const nb = near ? turfBbox(near) : null;
    const zones = new Set<string>();
    for (const f of data.seashore) {
      if (!near || !nb) break;
      const b = bboxOf(f);
      if (b[0] > nb[2] || b[2] < nb[0] || b[1] > nb[3] || b[3] < nb[1]) continue;
      try {
        if (booleanIntersects(f as PermitPoly, near)) zones.add(String(f.properties?.zone ?? 'Sea-shore zone'));
      } catch {
        /* a malformed polygon just does not count */
      }
    }
    seashore = { zones: [...zones] };
  }

  const decision: DecisionReading = {
    loaded: decisionText !== undefined,
    condition: decisionText ? findNestingCondition(decisionText) : null,
  };

  // Features that touch a buffer of the permit (km = 0: touch the permit itself).
  const touching = (feats: ContextFeature[], km: number) => {
    const zone = km > 0 ? buffer(focus as PermitPoly, km, { units: 'kilometers' }) : (focus as PermitPoly);
    if (!zone) return [];
    const zb = turfBbox(zone);
    return feats.filter((f) => {
      const b = bboxOf(f);
      if (b[0] > zb[2] || b[2] < zb[0] || b[1] > zb[3] || b[3] < zb[1]) return false;
      try {
        return booleanIntersects(f, zone);
      } catch {
        return false;
      }
    });
  };
  const people: PeopleReading | null | undefined =
    data.buildings === undefined ? undefined : data.buildings === null ? null : { buildings: data.buildings };
  const recreationFailed = [SPECS.rmkSites, SPECS.rmkTrails, SPECS.healthTrails, SPECS.planRecreation].some((s) => failed.has(s.name));
  const recreation: RecreationReading | null | undefined =
    data.recreation === undefined
      ? undefined
      : recreationFailed
        ? null
        : {
            near: [
              ...new Set(
                [
                  ...touching(data.recreation.filter((f) => f.properties?.kind !== 'recreation area in the general plan'), RECREATION_KM),
                  ...touching(data.recreation.filter((f) => f.properties?.kind === 'recreation area in the general plan'), PLAN_RECREATION_KM),
                ].map((f) => (f.properties?.nimi ? `${f.properties.kind}: ${f.properties.nimi}` : String(f.properties?.kind))),
              ),
            ],
          };
  const keyHabitat: KeyHabitatReading | null | undefined =
    data.keyHabitats === undefined
      ? undefined
      : failed.has(SPECS.keyHabitats.name)
        ? null
        : { near: touching(data.keyHabitats, KEY_HABITAT_KM).length > 0, overlaps: touching(data.keyHabitats, 0).length > 0 };
  const greenNetwork: GreenNetworkReading | null | undefined =
    data.greenNetwork === undefined
      ? undefined
      : failed.has(SPECS.greenNetwork.name)
        ? null
        : { inside: touching(data.greenNetwork, 0).some((f) => booleanIntersects(f, centroid(focus))) };

  const settlement: SettlementReading | null | undefined =
    data.settlements === undefined
      ? undefined
      : failed.has(SPECS.towns.name) || failed.has(SPECS.planSettlement.name)
        ? null
        : {
            near: [
              ...new Set(
                touching(data.settlements, SETTLEMENT_KM).map((f) =>
                  f.properties?.nimi ? String(f.properties.nimi) : String(f.properties?.kind),
                ),
              ),
            ],
          };
  const landscape: LandscapeReading | null | undefined =
    data.landscapes === undefined
      ? undefined
      : failed.has(SPECS.landscape.name)
        ? null
        : { inside: touching(data.landscapes, LANDSCAPE_KM).length > 0 };

  return {
    nesting, roads, water, oldStands, seashore, people, recreation, keyHabitat, greenNetwork, settlement, landscape,
    failed: data.failed, truncated: data.truncated, decision,
  };
}

/** Words that mark a sentence about nesting: nesting itself, birds, and the species decisions usually name. */
const NESTING_WORDS = /pesitsus|pesa|haudeper|linnu|kotkas|metsis|laanepüü|toonekurg|kakk|rähn|rohe?lind/i;
/** Named species, a distance or buffer, or a timing rule: things only a condition on this felling would say. */
const SPECIFIC_STRICT = /kalakotka|merikotka|metsis|laanepüü|toonekurg|kanakull|händkaku|\d+\s*m\b|puhver|väljaspool pesitsus|enne \d|pärast \d/i;
/** A month or the nesting period: specific only when the sentence is not standard text. */
const SPECIFIC_MONTH = /märts|aprill|\bmai\b|juun|juul|august|septemb|pesitsusaja|pesitsusperioodi/i;
/**
 * Standard text found in decisions without setting any condition: the general ban on destroying nests (LKS § 55) and the
 * "peak nesting period is 15 April to 15 July, felling is stopped" statement. Seen in the Rahula-Napanurga notice; other
 * standard phrasings may exist, so a 'specific' reading is a hint to read the text, not proof.
 */
const STANDARD_TEXT = /looduskaitseseadus|LKS\s*§|kõrgperiood/i;

export interface NestingCondition {
  /** 'specific': the decision sets its own condition. 'general': it only quotes the law. */
  kind: 'specific' | 'general';
  text: string;
}

/**
 * What the Board's decision text says about nesting, or null when it says nothing.
 * The 2024 notices carry species-specific conditions (osprey, hazel grouse, "fell outside the nesting period");
 * the 2020 to 2021 notices in the contested Ikla and Telise cases carried none; many decisions only cite LKS § 55,
 * the general ban on destroying nests, which is not a condition on this felling.
 */
export function findNestingCondition(text: string): NestingCondition | null {
  const sentences = text
    .split(/(?<=[^\d\s][.;!?])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => NESTING_WORDS.test(s));
  if (!sentences.length) return null;
  const clip = (s: string) => (s.length > 220 ? `${s.slice(0, 217)}…` : s);
  const specific = sentences.find((s) => SPECIFIC_STRICT.test(s) || (SPECIFIC_MONTH.test(s) && !STANDARD_TEXT.test(s)));
  if (specific) return { kind: 'specific', text: clip(specific) };
  return { kind: 'general', text: clip(sentences[0]) };
}

const decisionCache = new Map<string, string | null>();

/** The Board's decision text for the permit; undefined while loading, null when none is published. */
export function useDecisionText(id: string | null): string | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; text: string | null } | null>(null);
  const cached = id ? decisionCache.get(id) : undefined;

  useEffect(() => {
    if (!id || decisionCache.has(id)) return;
    let live = true;
    void fetchPermitDecisionReason(id).then((text) => {
      decisionCache.set(id, text ?? null);
      if (live) setLoaded({ id, text: text ?? null });
    });
    return () => {
      live = false;
    };
  }, [id]);

  if (!id) return undefined;
  if (cached !== undefined) return cached;
  return loaded?.id === id ? loaded.text : undefined;
}

/** React hook wrapper: the reading follows the radius slider without refetching. */
export function useContextReading(
  focus: PermitFeature | null,
  state: ContextState,
  radiusKm: number,
  decisionText: string | null | undefined,
): ContextReading | null {
  return useMemo(
    () => (focus && state.status === 'ready' ? readContext(focus, state.data, radiusKm, decisionText) : null),
    [focus, state, radiusKm, decisionText],
  );
}
