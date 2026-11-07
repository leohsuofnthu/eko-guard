import { useEffect, useMemo, useState } from 'react';

import { AlertPanel } from './components/alerts/AlertPanel';
import { PermitPanel } from './components/alerts/PermitPanel';
import { Intro, introAlreadySeen } from './components/brand/Intro';
import { useFocusAnalysis } from './hooks/useFocusAnalysis';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { MapView, type MapMode } from './components/map/MapContainer';
import {
  DEFAULT_SELECTED_WORK_CODES,
  type WorkCodeFilterId,
} from './config/fellingTypes';
import {
  DEFAULT_AUDIT_QUERY,
  REGION_PRESETS,
  type AuditQuery,
} from './config/regions';
import { useSpatialAudit } from './hooks/useSpatialAudit';
import {
  loadWatchSettings,
  useWatchAlerts,
  type WatchSettings,
} from './hooks/useWatchAlerts';
import {
  buildHeatClusters,
  buildPermitRiskIndex,
  type HeatCluster,
} from './services/heatClusters';
import { applyHabitatLayerFilter, applyWorkCodeFilter } from './services/spatialEngine';
import { HABITAT_LAYER_IDS } from './config/habitatLayers';
import type { HabitatLayerId } from './types';
import { DEFAULT_IMPACT_SETTINGS, type ImpactSettings } from './config/accumulatedImpact';

const DEFAULT_LAYERS: HabitatLayerId[] = [...HABITAT_LAYER_IDS];
const EMPTY_RISK = new Map<string, { score: number; level: string }>();

export default function App() {
  const [query, setQuery] = useState<AuditQuery>(DEFAULT_AUDIT_QUERY);
  const [watch, setWatchState] = useState<WatchSettings>(() => loadWatchSettings());
  const [activeLayers, setActiveLayers] = useState<HabitatLayerId[]>(DEFAULT_LAYERS);
  const [selectedWorkCodes, setSelectedWorkCodes] = useState<WorkCodeFilterId[]>(
    () => [...DEFAULT_SELECTED_WORK_CODES],
  );
  const [impactSettings, setImpactSettings] = useState<ImpactSettings>(DEFAULT_IMPACT_SETTINGS);
  const [focusPermitId, setFocusPermitId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [mapMode, setMapMode] = useState<MapMode>('overview');
  const [activeCluster, setActiveCluster] = useState<HeatCluster | null>(null);
  const [introDone, setIntroDone] = useState(introAlreadySeen);

  const setWatch = (patch: Partial<WatchSettings>) => {
    setWatchState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem('eko-guard-watch', JSON.stringify(next));
      return next;
    });
  };

  const {
    loading,
    enriching,
    progress,
    error,
    protectedZones,
    permits,
    sources,
    lastSyncedAt,
    refresh,
  } = useSpatialAudit(query, {
    pollMs: watch.enabled ? Math.max(watch.pollMinutes, 1) * 60_000 : null,
  });

  const habitatFiltered = useMemo(() => {
    if (!protectedZones || !permits) return null;
    return applyHabitatLayerFilter(protectedZones, permits, activeLayers);
  }, [protectedZones, permits, activeLayers]);

  const selectedWorkCodeSet = useMemo(
    () => new Set(selectedWorkCodes),
    [selectedWorkCodes],
  );

  const filtered = useMemo(() => {
    if (!habitatFiltered) return null;
    return applyWorkCodeFilter(habitatFiltered, selectedWorkCodeSet);
  }, [habitatFiltered, selectedWorkCodeSet]);

  const riskIndex = useMemo(
    () => (filtered ? buildPermitRiskIndex(filtered.permits) : null),
    [filtered],
  );

  const clusters = useMemo(
    () =>
      filtered && riskIndex
        ? buildHeatClusters(filtered.permits, riskIndex)
        : [],
    [filtered, riskIndex],
  );

  const criticalAlerts = useMemo(
    () => filtered?.alerts.filter((a) => a.severity === 'critical') ?? [],
    [filtered],
  );

  useWatchAlerts(criticalAlerts, watch);

  const region = REGION_PRESETS[query.regionId];

  // One analysis for the selected permit, shared by the map (ring, overlay, dots) and the side panel.
  const focusedFeature = useMemo(
    () => (focusPermitId ? (filtered?.permits.features.find((f) => f.properties.id === focusPermitId) ?? null) : null),
    [filtered, focusPermitId],
  );
  const analysis = useFocusAnalysis(focusedFeature, impactSettings, filtered?.protectedZones);
  const showPermitPanel = mapMode === 'detail' && focusedFeature != null;

  const enterDetailOnPermit = (permitId: string) => {
    setActiveCluster(null);
    setMapMode('detail');
    setFocusPermitId(permitId);
    setFocusToken((t) => t + 1);
  };

  const handleFocusAlert = (permitId: string) => {
    enterDetailOnPermit(permitId);
  };

  const handleToggleWorkCode = (code: WorkCodeFilterId) => {
    setSelectedWorkCodes((prev) => {
      if (prev.includes(code)) {
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const handleToggleLayer = (layerId: HabitatLayerId) => {
    setActiveLayers((prev) => {
      if (prev.includes(layerId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== layerId);
      }
      return [...prev, layerId];
    });
  };

  useEffect(() => {
    setFocusPermitId(null);
    setActiveCluster(null);
    setMapMode(query.regionId === 'estonia' ? 'overview' : 'detail');
  }, [query.regionId]);

  return (
    <>
    {introDone ? null : <Intro onDone={() => setIntroDone(true)} />}
    <DashboardLayout
      sources={sources}
      conflictCount={criticalAlerts.length}
      activeLayers={activeLayers}
      onToggleLayer={handleToggleLayer}
      selectedWorkCodes={selectedWorkCodes}
      onToggleWorkCode={handleToggleWorkCode}
      regionId={query.regionId}
      dateWindowId={query.dateWindowId}
      onRegionChange={(regionId) => setQuery((q) => ({ ...q, regionId }))}
      onDateWindowChange={(dateWindowId) => setQuery((q) => ({ ...q, dateWindowId }))}
      watch={watch}
      onWatchChange={setWatch}
      lastSyncedAt={lastSyncedAt}
      onRefresh={refresh}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {error && !filtered ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-fog-100 px-6 text-center">
            <p className="text-red-600">Failed to load spatial data: {error}</p>
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : (
          <MapView
            mode={mapMode}
            onModeChange={setMapMode}
            protectedZones={filtered?.protectedZones}
            permits={filtered?.permits}
            clusters={clusters}
            riskById={riskIndex?.byId ?? EMPTY_RISK}
            activeCluster={activeCluster}
            onSelectCluster={setActiveCluster}
            onSelectPermitFromCluster={enterDetailOnPermit}
            focusPermitId={focusPermitId}
            focusToken={focusToken}
            onSelectPermit={handleFocusAlert}
            impactSettings={impactSettings}
            analysis={analysis}
            onClearFocus={() => setFocusPermitId(null)}
            mapCenter={region.center}
            mapZoom={region.zoom}
            regionKey={query.regionId}
            regionLabel={`${region.label} — ${region.hint}`}
            loading={loading}
            enriching={enriching}
            progress={progress}
          />
        )}

        {showPermitPanel ? (
          <PermitPanel
            analysis={analysis}
            settings={impactSettings}
            onSettingsChange={setImpactSettings}
            onBack={() => setFocusPermitId(null)}
          />
        ) : (
          <AlertPanel
            alerts={filtered?.alerts ?? []}
            loading={loading}
            focusedPermitId={focusPermitId}
            onFocusAlert={handleFocusAlert}
          />
        )}
      </div>
    </DashboardLayout>
    </>
  );
}
