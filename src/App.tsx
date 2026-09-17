import { useEffect, useMemo, useState } from 'react';

import { AlertPanel } from './components/alerts/AlertPanel';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { MapView } from './components/map/MapContainer';
import { DraftInjunctionModal } from './components/modal/DraftInjunctionModal';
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
import { applyHabitatLayerFilter } from './services/spatialEngine';
import type { HabitatLayerId } from './types';

const DEFAULT_LAYERS: HabitatLayerId[] = ['birds', 'peatlands'];

export default function App() {
  const [query, setQuery] = useState<AuditQuery>(DEFAULT_AUDIT_QUERY);
  const [watch, setWatchState] = useState<WatchSettings>(() => loadWatchSettings());
  const [activeLayers, setActiveLayers] = useState<HabitatLayerId[]>(DEFAULT_LAYERS);
  const [draftPermitId, setDraftPermitId] = useState<string | null>(null);
  const [focusPermitId, setFocusPermitId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);

  const setWatch = (patch: Partial<WatchSettings>) => {
    setWatchState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem('eko-guard-watch', JSON.stringify(next));
      return next;
    });
  };

  const { loading, error, protectedZones, permits, sources, lastSyncedAt, refresh } =
    useSpatialAudit(query, {
      pollMs: watch.enabled ? Math.max(watch.pollMinutes, 1) * 60_000 : null,
    });

  const filtered = useMemo(() => {
    if (!protectedZones || !permits) return null;
    return applyHabitatLayerFilter(protectedZones, permits, activeLayers);
  }, [protectedZones, permits, activeLayers]);

  const criticalAlerts = useMemo(
    () => filtered?.alerts.filter((a) => a.severity === 'critical') ?? [],
    [filtered],
  );

  useWatchAlerts(criticalAlerts, watch);

  const region = REGION_PRESETS[query.regionId];

  const draftPermit =
    draftPermitId && filtered
      ? (filtered.permits.features.find((f) => f.properties.id === draftPermitId)
          ?.properties ?? null)
      : null;

  const handleFocusAlert = (permitId: string) => {
    setFocusPermitId(permitId);
    setFocusToken((t) => t + 1);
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

  // Clear map focus when region changes
  useEffect(() => {
    setFocusPermitId(null);
  }, [query.regionId]);

  return (
    <DashboardLayout
      sources={sources}
      conflictCount={criticalAlerts.length}
      activeLayers={activeLayers}
      onToggleLayer={handleToggleLayer}
      regionId={query.regionId}
      dateWindowId={query.dateWindowId}
      onRegionChange={(regionId) => setQuery((q) => ({ ...q, regionId }))}
      onDateWindowChange={(dateWindowId) => setQuery((q) => ({ ...q, dateWindowId }))}
      watch={watch}
      onWatchChange={setWatch}
      lastSyncedAt={lastSyncedAt}
      onRefresh={refresh}
    >
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {error ? (
          <div className="flex flex-1 items-center justify-center text-red-600">
            <p>Failed to load spatial data: {error}</p>
          </div>
        ) : filtered ? (
          <MapView
            protectedZones={filtered.protectedZones}
            permits={filtered.permits}
            focusPermitId={focusPermitId}
            focusToken={focusToken}
            mapCenter={region.center}
            mapZoom={region.zoom}
            regionKey={query.regionId}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center bg-gray-100 text-gray-500">
            {loading ? <p>Fetching live WFS layers…</p> : <p>No spatial data available.</p>}
          </div>
        )}

        <AlertPanel
          alerts={filtered?.alerts ?? []}
          loading={loading}
          focusedPermitId={focusPermitId}
          onFocusAlert={handleFocusAlert}
          onReviewDraft={setDraftPermitId}
        />
      </div>

      <DraftInjunctionModal
        permit={draftPermit}
        onClose={() => setDraftPermitId(null)}
      />
    </DashboardLayout>
  );
}
