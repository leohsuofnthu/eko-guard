import { centroid } from '@turf/turf';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { DEFAULT_IMPACT_SETTINGS, fetchRadiusFor, type ImpactSettings } from '../config/accumulatedImpact';
import { HABITAT_LAYER_BY_ID } from '../config/habitatLayers';
import { DEFAULT_OVERLAYS, layersForRank, type OverlayKey, type OverlayToggles } from '../config/basemaps';
import { designationConcentration } from '../services/designationConcentration';
import { assessImpact, computeAccumulatedImpact } from '../services/accumulatedImpact';
import { useContextLayers, useContextReading, useDecisionText } from '../services/contextLayers';
import { aroundRows, aroundSummary, noticeShare, type AroundRow } from '../services/aroundPermit';
import { usePressureNearby } from '../services/pressureLayers';
import { fetchProtectedZonesAround, withHabitatOverlap, zonesOverlapping } from '../services/spatialEngine';
import { computeTriage, insideZoneLabels, isMissingNestingCondition, v6Inputs } from '../services/triageRank';
import type { HabitatLayerId, PermitFeature, ProtectedZoneCollection, ProtectedZoneFeature } from '../types';

/**
 * Everything the map and the side panel need to know about the selected permit, loaded once:
 * surrounding activity, context layers, and the resulting assessment.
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
  // The look-first rank is always read at the stored list's setting (3 km, 10 years), so the panel and the list agree.
  // The radius and look-back controls change what the panel says about the surroundings, not the rank.
  const rankSettings = DEFAULT_IMPACT_SETTINGS;
  const rankPressure = usePressureNearby(focus, rankSettings.radiusKm);
  const rankContext = useContextLayers(focus, rankSettings.radiusKm);
  const rankReading = useContextReading(focus, rankContext, rankSettings.radiusKm, decisionText);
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
    const impact = computeAccumulatedImpact(focus, pressure.data.items, settings);
    // A notice opened from a link was loaded on its own, so check it against the protected areas around it here
    // (the same step the MCP and the stored scores take in screenNotice), limited to the layers switched on.
    const active = activeLayers ? new Set(activeLayers) : null;
    const checked = aroundReady
      ? withHabitatOverlap(focus, around.zones.filter((z) => !active || active.has(z.properties.layerId)))
      : focus;
    return assessImpact(checked, impact, settings, pressure.data, contextReading, designations);
  }, [focus, pressure, settings, contextReading, designations, aroundReady, around, activeLayers]);

  // Same steps at the fixed rank setting; used only for the rank.
  const rankDesignations = useMemo(
    () =>
      focus && aroundReady && rankPressure.status === 'ready'
        ? designationConcentration(focus, allZones, rankPressure.data.items, fetchRadiusFor(rankSettings.radiusKm), focus.properties.approvedAtMs || Date.now())
        : null,
    [focus, aroundReady, allZones, rankPressure, rankSettings.radiusKm],
  );
  const rankAssessment = useMemo(() => {
    if (!focus || rankPressure.status !== 'ready' || !rankDesignations) return null;
    const impact = computeAccumulatedImpact(focus, rankPressure.data.items, rankSettings);
    const active = activeLayers ? new Set(activeLayers) : null;
    const checked = aroundReady
      ? withHabitatOverlap(focus, around.zones.filter((z) => !active || active.has(z.properties.layerId)))
      : focus;
    return assessImpact(checked, impact, rankSettings, rankPressure.data, rankReading, rankDesignations);
  }, [focus, rankPressure, rankSettings, rankReading, rankDesignations, aroundReady, around, activeLayers]);

  // The same rank the stored scores and the MCP list use, with its parts, so the map can say why a notice ranks high.
  const triage = useMemo(() => {
    if (!focus || !rankAssessment || !rankDesignations || !rankReading) return null;
    const { notMeasured: v6NotMeasured, ...v6 } = v6Inputs(focus, rankReading);
    return computeTriage({
      ...v6,
      sensitivity: rankAssessment.sensitivity,
      pressure: rankAssessment.pressure,
      insideZones: insideZoneLabels(focus, allZones?.features),
      missingCondition: isMissingNestingCondition(focus, rankReading),
      clearFelling: /LR/.test(String(focus.properties.workCode ?? '')),
      concentration: rankDesignations.zones,
      oldStands: rankReading.oldStands,
      seashore: rankReading.seashore,
      notMeasured: [
        ...(around?.failed ?? []).map((l) => `designated areas (${l})`),
        ...(rankReading.oldStands === null ? ['old pine and spruce stands'] : []),
        ...(rankReading.seashore === null ? ['sea-shore zones'] : []),
        ...v6NotMeasured,
      ],
    });
  }, [focus, rankAssessment, rankDesignations, rankReading, allZones, around]);

  // Show the evidence without a trip to the Layers menu: when a permit's rank is first known, turn on the layers behind
  // its reasons. Once per permit, so the user's own toggles stay while it is open.
  const autoFor = useRef<string | null>(null);
  useEffect(() => {
    if (!triage || !focusId || autoFor.current === focusId) return;
    autoFor.current = focusId;
    setLayers(layersForRank(triage.parts));
  }, [triage, focusId]);

  // The protected areas the permit really overlaps: the direct answer to "is it in a protected area?", drawn bold on the map.
  const overlapZones = useMemo(
    () => (focus && aroundReady ? zonesOverlapping(focus, allZones?.features ?? []) : null),
    [focus, aroundReady, allZones],
  );

  // "Around this permit": short rows in map colours and one plain sentence; shared by the panel and the map legend.
  const aroundCard = useMemo(() => {
    if (!focus || !assessment || !contextReading) return null;
    const rows = aroundRows({
      inRange: assessment.impact.inRange,
      radiusKm: settings.radiusKm,
      windowYears: settings.windowYears,
      context: contextReading,
      insideZones: (overlapZones ?? []).map((z) => `${HABITAT_LAYER_BY_ID[z.properties.layerId]?.label ?? z.properties.layerId}: ${z.properties.name}`),
      missingNestingCondition: isMissingNestingCondition(focus, contextReading),
    });
    return { rows, summary: aroundSummary(rows, assessment.pressure, noticeShare(assessment.impact.inRange, settings.radiusKm), settings) };
  }, [focus, assessment, contextReading, overlapZones, settings]);

  // A tapped row: the map then shows only that evidence. Cleared when another permit opens.
  const [spotlight, setSpotlightState] = useState<{ id: string; row: AroundRow } | null>(null);
  const setSpotlight = useCallback((row: AroundRow | null) => setSpotlightState(row && focusId ? { id: focusId, row } : null), [focusId]);
  const activeSpotlight = spotlight?.id === focusId ? spotlight.row : null;

  return { focus, lon, lat, pressure, context, layers, setLayer, assessment, triage, overlapZones, around: aroundCard, spotlight: activeSpotlight, setSpotlight };
}

export type FocusAnalysis = ReturnType<typeof useFocusAnalysis>;
