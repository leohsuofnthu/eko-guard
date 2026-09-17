import { useState } from 'react';

import { AlertPanel } from './components/alerts/AlertPanel';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { MapView } from './components/map/MapContainer';
import { DraftInjunctionModal } from './components/modal/DraftInjunctionModal';
import { useSpatialAudit } from './hooks/useSpatialAudit';

export default function App() {
  const { loading, error, protectedZones, permits, alerts, sources } =
    useSpatialAudit();
  const [draftPermitId, setDraftPermitId] = useState<string | null>(null);
  const [focusPermitId, setFocusPermitId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);

  const conflictCount = alerts.filter((a) => a.severity === 'critical').length;
  const draftPermit =
    draftPermitId && permits
      ? (permits.features.find((f) => f.properties.id === draftPermitId)?.properties ??
        null)
      : null;

  const handleFocusAlert = (permitId: string) => {
    setFocusPermitId(permitId);
    setFocusToken((t) => t + 1);
  };

  return (
    <DashboardLayout sources={sources} conflictCount={conflictCount}>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {error ? (
          <div className="flex flex-1 items-center justify-center text-red-600">
            <p>Failed to load spatial data: {error}</p>
          </div>
        ) : protectedZones && permits ? (
          <MapView
            protectedZones={protectedZones}
            permits={permits}
            focusPermitId={focusPermitId}
            focusToken={focusToken}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center bg-gray-100 text-gray-500">
            {loading ? <p>Fetching live WFS layers…</p> : <p>No spatial data available.</p>}
          </div>
        )}

        <AlertPanel
          alerts={alerts}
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
