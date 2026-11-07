import { centroid } from '@turf/turf';
import { useCallback, useMemo, useState } from 'react';

import { fetchRadiusFor, type ImpactSettings } from '../config/accumulatedImpact';
import { DEFAULT_OVERLAYS, type OverlayKey, type OverlayToggles } from '../config/basemaps';
import { WEIGHTED_BASELINE } from '../config/nationalBaseline';
import { designationConcentration } from '../services/designationConcentration';
import { applyNoticeTreeWeights, assessImpact, computeAccumulatedImpact } from '../services/accumulatedImpact';
import { useContextLayers, useContextReading, useDecisionText } from '../services/contextLayers';
import { usePressureNearby } from '../services/pressureLayers';
import { useTreeCover } from '../services/treeCover';
import type { PermitFeature, ProtectedZoneCollection } from '../types';

/**
 * Everything the map and the side panel need to know about the selected permit, loaded once:
 * surrounding activity, the satellite check, and the resulting assessment.
 */
export function useFocusAnalysis(
  focus: PermitFeature | null,
  settings: ImpactSettings,
  /** Designated areas on the map (protected, Natura, compensation ...), for the concentration line. */
  zones?: ProtectedZoneCollection | null,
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

  const assessment = useMemo(() => {
    if (!focus || pressure.status !== 'ready') return null;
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
    const designations = designationConcentration(focus, zones, pressure.data.items, fetchRadiusFor(settings.radiusKm));
    return assessImpact(focus, impact, settings, pressure.data, ready?.meta ?? null, weighted, contextReading, designations);
  }, [focus, pressure, settings, tree.state, contextReading, zones]);

  return { focus, lon, lat, pressure, tree, context, layers, setLayer, assessment };
}

export type FocusAnalysis = ReturnType<typeof useFocusAnalysis>;
