// The "look first" rank: one formula for the map and the stored scores (ingest), so a notice ranks the same in the MCP
// list and on the map. It orders a work list. It is NOT a measure of risk and NOT a finding that a permit is unlawful.
// Point values are first guesses; `npm run calibrate` (ingest) measures them against known contested notices.
import { booleanPointInPolygon, centroid, point } from '@turf/turf';

import type { Tier } from '../config/accumulatedImpact';
import type { PermitFeature } from '../types';
import { crossesNestingPeak } from './accumulatedImpact';
import type { ContextReading, OldStandReading, ShoreReading } from './contextLayers';
import type { DesignationConcentration } from './designationConcentration';

export const ZONE_LABEL: Record<string, string> = {
  birds: 'bird area',
  peatlands: 'peatland',
  vep: 'old-forest habitat',
  natura: 'Natura 2000',
  protected: 'protected area',
  hoiuala: 'conservation zone',
  compensation: 'compensation area',
};

const SENS_POINTS: Record<string, number> = { high: 6, medium: 3, low: 1, none: 0 };
const PRESS_POINTS: Record<string, number> = { high: 4, medium: 2, low: 0 };

/** Points for how much of a designated area (compensation area, Natura, old-forest...) is already under notices. */
export function concentrationPoints(zones: Pick<DesignationConcentration, 'share2018' | 'share6m' | 'n90'>[]): number {
  let best = 0;
  for (const z of zones) {
    const p =
      (z.share2018 >= 0.3 ? 4 : z.share2018 >= 0.15 ? 2.5 : z.share2018 >= 0.05 ? 1 : 0) +
      (z.share6m >= 0.05 ? 2 : z.share6m >= 0.02 ? 1 : 0) +
      (z.n90 >= 10 ? 1.5 : 0);
    best = Math.max(best, p);
  }
  return Math.min(best, 7);
}

export const oldStandPoints = (old: Pick<OldStandReading, 'conifer100' | 'conifer150'> | null | undefined): number =>
  old ? (old.conifer100 >= 0.5 ? 2 : old.conifer100 >= 0.2 ? 1 : 0) + (old.conifer150 >= 0.3 ? 1 : 0) : 0;

export const shorePoints = (shore: Pick<ShoreReading, 'zones'> | null | undefined): number => (shore?.zones.length ? 1.5 : 0);

/** Old conifer stands and sea-shore zones together. A layer that failed to load gives no points. */
export const extraPoints = (old: Parameters<typeof oldStandPoints>[0], shore: Parameters<typeof shorePoints>[0]): number =>
  oldStandPoints(old) + shorePoints(shore);

/** Designated areas that contain the permit's centre, as "bird area: Name". */
export function insideZoneLabels(focus: PermitFeature, zones: { properties: { layerId: string; name: string } }[] | null | undefined): string[] {
  if (!zones?.length) return [];
  const pt = point(centroid(focus).geometry.coordinates);
  return zones
    .filter((z) => {
      try {
        return booleanPointInPolygon(pt, z as never);
      } catch {
        return false;
      }
    })
    .map((z) => `${ZONE_LABEL[z.properties.layerId] ?? z.properties.layerId}: ${z.properties.name}`);
}

/**
 * True when the permit is valid across the nesting season, a meaningful share of it is red nesting-peace area outside
 * protected areas, and the decision text sets no nesting condition of its own.
 */
export function isMissingNestingCondition(focus: PermitFeature, ctx: ContextReading): boolean {
  const spans = crossesNestingPeak(focus.properties.approvedAtMs, focus.properties.validUntilMs);
  const red = ctx.nesting && ctx.nesting.protectedShare < 0.9 * ctx.nesting.redShare ? ctx.nesting.redShare : 0;
  return !!spans && red >= 0.1 && ctx.decision.condition?.kind !== 'specific';
}

export interface TriageInput {
  sensitivity: Tier | 'none';
  pressure: Tier;
  insideZones: string[];
  missingCondition: boolean;
  clearFelling: boolean;
  concentration: DesignationConcentration[];
  oldStands?: OldStandReading | null;
  seashore?: ShoreReading | null;
  /** v6. Buildings within about 500 m of the permit's centre. */
  buildingsNear?: number | null;
  /** v6. RMK recreation sites, hiking and health trails within 1 km, general-plan recreation areas within 300 m. */
  recreationNear?: string[] | null;
  /** v6. A key habitat within 200 m that the permit does not overlap. */
  keyHabitatNear?: boolean | null;
  /** v6. State forest (RMK): the register names an RMK region for the notice. */
  stateForest?: boolean;
  /** v6. The permit's centre lies in a general-plan green network area. */
  greenNetwork?: boolean | null;
  /** v7. Towns, villages or planned settlement areas within 1 km, by name. */
  settlementNear?: string[] | null;
  /** v7. A valuable landscape of the general plan within 100 m. */
  valuableLandscape?: boolean | null;
  /** Layers that could not be read. They add no points, and the rank says so instead of reading as "nothing found". */
  notMeasured?: string[];
}

/**
 * The v6 inputs from a context reading, with the layers that could not be read. Shared by the map (useFocusAnalysis)
 * and the servers (screenNotice) so both turn the same reading into the same points.
 */
export function v6Inputs(focus: PermitFeature, ctx: ContextReading) {
  const notMeasured = [
    ...(ctx.people === null ? ['buildings nearby'] : []),
    ...(ctx.recreation === null ? ['recreation sites and trails'] : []),
    ...(ctx.keyHabitat === null ? ['key habitats nearby'] : []),
    ...(ctx.greenNetwork === null ? ['green network'] : []),
    ...(ctx.settlement === null ? ['towns and villages nearby'] : []),
    ...(ctx.landscape === null ? ['valuable landscapes'] : []),
  ];
  return {
    buildingsNear: ctx.people?.buildings ?? null,
    recreationNear: ctx.recreation?.near ?? null,
    keyHabitatNear: ctx.keyHabitat ? ctx.keyHabitat.near && !ctx.keyHabitat.overlaps : null,
    stateForest: focus.properties.ownership === 'state',
    greenNetwork: ctx.greenNetwork?.inside ?? null,
    settlementNear: ctx.settlement?.near ?? null,
    valuableLandscape: ctx.landscape?.inside ?? null,
    notMeasured,
  };
}

/** v6: forest next to homes. Contested notices often sit next to villages or towns (Ikla, Päraküla); 23% of random notices have 10+ buildings within 500 m, 5% have 30+. */
export const homesPoints = (buildings: number | null | undefined): number => (buildings == null ? 0 : buildings >= 30 ? 3 : buildings >= 10 ? 2 : 0);

export interface TriagePart {
  key: string;
  label: string;
  points: number;
  why: string;
}
export interface Triage {
  rank: number;
  /** Only the parts that added points. */
  parts: TriagePart[];
  notMeasured: string[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function computeTriage(i: TriageInput): Triage {
  const parts: TriagePart[] = [];
  const add = (key: string, label: string, points: number, why: string) => {
    if (points > 0) parts.push({ key, label, points, why });
  };
  add('sensitivity', 'Sensitive place', SENS_POINTS[i.sensitivity] ?? 0, `Sensitivity is ${i.sensitivity}`);
  add('pressure', 'Cutting already around', PRESS_POINTS[i.pressure] ?? 0, i.pressure === 'high' ? 'Among the busiest areas for felling' : 'Busier than typical');
  add('inside', 'Inside designated areas', Math.min(i.insideZones.length, 3) * 1.5, i.insideZones.slice(0, 3).join('; '));
  add('nesting', 'No nesting condition', i.missingCondition ? 3 : 0, 'Valid across 15 Apr to 15 Jul, red nesting-peace area, and the decision sets no condition of its own');
  add('clear', 'Clear-felling', i.clearFelling ? 1 : 0, 'Final felling (LR)');
  const conc = concentrationPoints(i.concentration);
  const worst = [...i.concentration].sort((a, b) => concentrationPoints([b]) - concentrationPoints([a]))[0];
  add('concentration', 'Protected area already cut', conc, worst ? `${worst.name}: ${pct(worst.share2018)} under notices since 2018, ${pct(worst.share6m)} in the last 6 months, ${worst.n90} notices in 90 days` : '');
  add('oldstands', 'Old pine or spruce', oldStandPoints(i.oldStands), i.oldStands ? `${pct(i.oldStands.conifer100)} of the notice on stands aged 100+${i.oldStands.conifer150 >= 0.3 ? `, ${pct(i.oldStands.conifer150)} aged 150+` : ''}` : '');
  add('seashore', 'Near sea-shore zone', shorePoints(i.seashore), (i.seashore?.zones ?? []).join('; '));
  // v6 reasons, chosen by comparing contested notices with random ones (docs/scoring.md). First guesses, like the rest.
  add('homes', 'Forest next to homes', homesPoints(i.buildingsNear), `${i.buildingsNear} buildings within about 500 m`);
  add('state', 'State forest clear-felling', i.stateForest && i.clearFelling ? 1 : 0, 'RMK clear-felling: courts have weighed conservation and local involvement more heavily in state forest');
  add('keyhabitat', 'Key habitat nearby', i.keyHabitatNear ? 1 : 0, 'A registered key habitat lies within 200 m');
  add('recreation', 'Forest used for recreation', i.recreationNear?.length ? 1 : 0, (i.recreationNear ?? []).slice(0, 3).join('; '));
  add('greennetwork', 'Clear-felling in a green network', i.greenNetwork && i.clearFelling ? 0.5 : 0, 'Inside a green network area of the general plan (plans do not cover every area)');
  // v7: residents' disputes (Märjamaa, Nursipalu, Vaadimäe, Valgevälja) sit next to a town or village; 6% of random notices do.
  add('settlement', 'Forest next to a town or village', i.settlementNear?.length ? 1 : 0, `Within 1 km: ${(i.settlementNear ?? []).slice(0, 3).join(', ')}`);
  add('landscape', 'Valuable landscape', i.valuableLandscape ? 1 : 0, 'Within 100 m of a valuable landscape in the general plan (Valgevälja, 3-22-44); 6% of random notices');
  return { rank: parts.reduce((s, p) => s + p.points, 0), parts, notMeasured: i.notMeasured ?? [] };
}
