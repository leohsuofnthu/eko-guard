import { useEffect, useState } from 'react';

import { runSpatialAudit } from '../services/spatialEngine';
import type {
  Alert,
  ApiSourceStates,
  PermitCollection,
  ProtectedZoneCollection,
} from '../types';

interface UseSpatialAuditResult {
  loading: boolean;
  error: string | null;
  protectedZones: ProtectedZoneCollection | null;
  permits: PermitCollection | null;
  alerts: Alert[];
  sources: ApiSourceStates;
}

const INITIAL_SOURCES: ApiSourceStates = {
  metsaregister: 'loading',
  eelis: 'loading',
};

export function useSpatialAudit(): UseSpatialAuditResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [protectedZones, setProtectedZones] = useState<ProtectedZoneCollection | null>(null);
  const [permits, setPermits] = useState<PermitCollection | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [sources, setSources] = useState<ApiSourceStates>(INITIAL_SOURCES);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        setSources(INITIAL_SOURCES);
        const result = await runSpatialAudit();
        if (cancelled) return;
        setProtectedZones(result.protectedZones);
        setPermits(result.permits);
        setAlerts(result.alerts);
        setSources(result.sources);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Spatial audit failed');
        setSources({ metsaregister: 'error', eelis: 'error' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { loading, error, protectedZones, permits, alerts, sources };
}
