import { centroid } from '@turf/turf';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { fetchRadiusFor, type ImpactSettings } from '../config/accumulatedImpact';
import { DEFAULT_OVERLAYS, type OverlayKey, type OverlayToggles } from '../config/basemaps';
import { WEIGHTED_BASELINE } from '../config/nationalBaseline';
import { designationConcentration } from '../services/designationConcentration';
import { applyNoticeTreeWeights, assessImpact, computeAccumulatedImpact } from '../services/accumulatedImpact';
import { useContextLayers, useContextReading, useDecisionText } from '../services/contextLayers';
import { usePressureNearby } from '../services/pressureLayers';
import { fetchProtectedZonesAround, withHabitatOverlap } from '../services/spatialEngine';
import { computeTriage, insideZoneLabels, isMissingNestingCondition, v6Inputs } from '../services/triageRank';
import { useTreeCover } from '../services/treeCover';
import type { HabitatLayerId, PermitFeature, ProtectedZoneCollection, ProtectedZoneFeature } from '../types';

/**
 * Everything the map and the side panel need to know about the selected permit, loaded once:
 * surrounding activity, the satellite check, and the resulting assessment.
 */
export function useFocusAnalysis(
  focus: PermitFeature | null,
  settings: ImpactSettings,
  /** Designated areas on the map (protected, Natura, compensation ...), for the concentration line. */
  zones?: ProtectedZoneCollection | null,
  /** The protected-area layers switched on; a notice opened from a link is checked against these. */
  activeLayers?: readonly HabitatLayerId[],
) {
  const [lon, lat] = useMemo<[number, number]>(
    () => (focus ? (centroid(focus).geometry.coordinates as [number, number]) : [0, 0]),
    [focus],
  );
  const pressure = usePressureNearby(focus, settings.radiusKm);
  const context = useContextLayers(focus, settings.radiusKm);
  const decisionText = useDecisionText(focus?.properties.id ?? null);
  const contextReading = useContextReading(focus, context, settings.radiusKm, decisionText);
  const tree = useTreeCover(focus?.properties.id ?? null, lon, lat);
  const [layers, setLayers] = useState<OverlayToggles>(DEFAULT_OVERLAYS);
  const setLayer = useCallback((key: OverlayKey, on: boolean) => setLayers((prev) => ({ ...prev, [key]: on })), []);

  // Designated areas read around this permit itself: the map's own set only covers the loaded region and time window,
  // so a notice opened from a link, or an old one, would otherwise be checked against nothing.
  const [around, setAround] = useState<{ id: string; zones: ProtectedZoneFeature[]; failed: string[] } | null>(null);
  const focusId = focus?.properties.id ?? null;
  useEffect(() => {
    if (!focusId) return;
    let live = true;
    void fetchProtectedZonesAround(lon, lat).then((r) => live && setAround({ id: focusId, zones: r.zones, failed: r.failed }));
    return () => {
      live = false;
    };
  }, [focusId, lon, lat]);
  const aroundReady = around?.id === focusId;
  const allZones = useMemo<ProtectedZoneCollection | null>(() => {
    const seen = new Set<string>();
    const features = [...(zones?.features ?? []), ...(aroundReady ? around.zones : [])].filter((f) => {
      const k = `${f.properties.layerId}|${f.properties.name}|${f.properties.code ?? ''}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
    return { type: 'FeatureCollection', features };
  }, [zones, around, aroundReady]);

  // Designated areas around the permit and how much of each is already under notices (also feeds the rank).
  const designations = useMemo(
    () =>
      focus && aroundReady && pressure.status === 'ready'
        ? // As of the approval date, so an old notice is judged by what stood then, not by what has happened since.
          designationConcentration(focus, allZones, pressure.data.items, fetchRadiusFor(settings.radiusKm), focus.properties.approvedAtMs || Date.now())
        : null,
    [focus, aroundReady, allZones, pressure, settings.radiusKm],
  );

  const assessment = useMemo(() => {
    if (!focus || pressure.status !== 'ready' || !designations) return null;
    const ready = tree.state.status === 'ready' ? tree.state : null;
    // Old final-felling notices that still stand under trees count for less, but only when a baseline built the same
    // way exists; otherwise the percentile would compare a re-weighted score with an unweighted baseline.
    const weighted =
      ready != null &&
      WEIGHTED_BASELINE != null &&
      WEIGHTED_BASELINE.imageryYear === Number(ready.meta.scene.date.slice(0, 4)) &&
      Object.keys(ready.notices).length > 0;
    const items = weighted ? applyNoticeTreeWeights(pressure.data.items, ready.notices, ready.meta.scene.date) : pressure.data.items;
    const impact = computeAccumulatedImpact(focus, items, settings);
    // A notice opened from a link was loaded on its own, so check it against the protected areas around it here
    // (the same step the MCP and the stored scores take in screenNotice), limited to the layers switched on.
    const active = activeLayers ? new Set(activeLayers) : null;
    const checked = aroundReady
      ? withHabitatOverlap(focus, around.zones.filter((z) => !active || active.has(z.properties.layerId)))
      : focus;
    return assessImpact(checked, impact, settings, pressure.data, ready?.meta ?? null, weighted, contextReading, designations);
  }, [focus, pressure, settings, tree.state, contextReading, designations, aroundReady, around, activeLayers]);

  // The same rank the stored scores and the MCP list use, with its parts, so the map can say why a notice ranks high.
  const triage = useMemo(() => {
    if (!focus || !assessment || !designations || !contextReading) return null;
    const { notMeasured: v6NotMeasured, ...v6 } = v6Inputs(focus, contextReading);
    return computeTriage({
      ...v6,
      sensitivity: assessment.sensitivity,
      pressure: assessment.pressure,
      insideZones: insideZoneLabels(focus, allZones?.features),
      missingCondition: isMissingNestingCondition(focus, contextReading),
      clearFelling: /LR/.test(String(focus.properties.workCode ?? '')),
      concentration: designations.zones,
      oldStands: contextReading.oldStands,
      seashore: contextReading.seashore,
      notMeasured: [
        ...(around?.failed ?? []).map((l) => `designated areas (${l})`),
        ...(contextReading.oldStands === null ? ['old pine and spruce stands'] : []),
        ...(contextReading.seashore === null ? ['sea-shore zones'] : []),
        ...v6NotMeasured,
      ],
    });
  }, [focus, assessment, designations, contextReading, allZones, around]);

  return { focus, lon, lat, pressure, tree, context, layers, setLayer, assessment, triage };
}

export type FocusAnalysis = ReturnType<typeof useFocusAnalysis>;
