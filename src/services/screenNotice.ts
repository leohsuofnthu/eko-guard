// One notice screen, end to end: the steps the map's focus card runs, as plain functions for the servers.
// The MCP (assess_permit, scan) and the stored scores (ingest) both call this, so they cannot drift apart from each
// other; the map runs the same steps incrementally in useFocusAnalysis. Change a step here and there together.
import { fetchRadiusFor, type ImpactSettings, type PressureSource } from '../config/accumulatedImpact';
import type { PermitFeature, ProtectedZoneFeature } from '../types';
import { assessImpact, computeAccumulatedImpact } from './accumulatedImpact';
import { fetchContext, readContext, type ContextData } from './contextLayers';
import { designationConcentration } from './designationConcentration';
import { fetchPressureNear, type PressureData, type PressureItem } from './pressureLayers';
import { fetchProtectedZonesAround, withHabitatOverlap } from './spatialEngine';
import { computeTriage, insideZoneLabels, isMissingNestingCondition, v6Inputs } from './triageRank';

export interface ScreeningData {
  pressure: PressureData;
  context: ContextData;
  zones: { zones: ProtectedZoneFeature[]; failed: string[] };
}

/** Everything a screen reads from the public layers, with the same box sizes the map uses. */
export async function fetchScreeningData(
  lon: number,
  lat: number,
  radiusKm: number,
  signal: AbortSignal,
  /** e.g. ['permit'] when the caller holds its own copy of the notices (ingest). */
  excludePressure: PressureSource[] = [],
): Promise<ScreeningData> {
  const boxKm = fetchRadiusFor(radiusKm);
  const [pressure, context, zones] = await Promise.all([
    fetchPressureNear(lon, lat, boxKm, signal, excludePressure),
    fetchContext(lon, lat, boxKm, signal),
    fetchProtectedZonesAround(lon, lat),
  ]);
  return { pressure, context, zones };
}

/** Score one notice from loaded data. Pure: no fetching. */
export function screenNotice(
  focus: PermitFeature,
  data: ScreeningData,
  settings: ImpactSettings,
  /** Notices the caller loaded itself (ingest reads them from Postgres). */
  extraItems: PressureItem[] = [],
) {
  const boxKm = fetchRadiusFor(settings.radiusKm);
  const items = [...data.pressure.items, ...extraItems];
  const zoneFc = { type: 'FeatureCollection' as const, features: data.zones.zones };
  const impact = computeAccumulatedImpact(focus, items, settings);
  const ctx = readContext(focus, data.context, settings.radiusKm, focus.properties.reason);
  // As of the approval date, so an old notice is judged by what stood then, not by what has happened since.
  const asOf = Number(focus.properties.approvedAtMs) || Date.now();
  const conc = designationConcentration(focus, zoneFc, items, boxKm, asOf);
  // A notice loaded on its own has not been checked against protected areas yet; the sensitivity rule needs that.
  const checked = withHabitatOverlap(focus, data.zones.zones);
  const assessment = assessImpact(checked, impact, settings, data.pressure, null, false, ctx, conc);
  const inside = insideZoneLabels(focus, data.zones.zones);
  const missingCondition = isMissingNestingCondition(focus, ctx);
  const clearFelling = /LR/.test(String(focus.properties.workCode ?? ''));
  const { notMeasured: v6NotMeasured, ...v6 } = v6Inputs(focus, ctx);
  const triage = computeTriage({
    ...v6,
    sensitivity: assessment.sensitivity,
    pressure: assessment.pressure,
    insideZones: inside,
    missingCondition,
    clearFelling,
    concentration: conc.zones,
    oldStands: ctx.oldStands,
    seashore: ctx.seashore,
    notMeasured: [
      ...data.zones.failed.map((l) => `designated areas (${l})`),
      ...(ctx.oldStands === null ? ['old pine and spruce stands'] : []),
      ...(ctx.seashore === null ? ['sea-shore zones'] : []),
      ...v6NotMeasured,
    ],
  });
  return { items, impact, ctx, conc, assessment, inside, missingCondition, clearFelling, triage };
}

export type Screening = ReturnType<typeof screenNotice>;
