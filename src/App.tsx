import { useMemo, useState } from 'react';

import { AlertPanel } from './components/alerts/AlertPanel';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { MapView } from './components/map/MapContainer';
import { DraftInjunctionModal } from './components/modal/DraftInjunctionModal';
import { useSpatialAudit } from './hooks/useSpatialAudit';
import { applyHabitatLayerFilter } from './services/spatialEngine';
import type { HabitatLayerId } from './types';

const DEFAULT_LAYERS: HabitatLayerId[] = ['birds', 'peatlands'];

export default function App() {
  const { loading, error, protectedZones, permits, sources } = useSpatialAudit();
  const [activeLayers, setActiveLayers] = useState<HabitatLayerId[]>(DEFAULT_LAYERS);
  const [draftPermitId, setDraftPermitId] = useState<string | null>(null);
  const [focusPermitId, setFocusPermitId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);

  const filtered = useMemo(() => {
    if (!protectedZones || !permits) return null;
    return applyHabitatLayerFilter(protectedZones, permits, activeLayers);
  }, [protectedZones, permits, activeLayers]);

  const conflictCount =
    filtered?.alerts.filter((a) => a.severity === 'critical').length ?? 0;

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
        // Keep at least one layer so the demo never goes empty
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== layerId);
      }
      return [...prev, layerId];
    });
  };

  return (
    <DashboardLayout
      sources={sources}
      conflictCount={conflictCount}
      activeLayers={activeLayers}
      onToggleLayer={handleToggleLayer}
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
