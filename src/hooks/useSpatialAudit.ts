import { useEffect, useState } from 'react';

import { runSpatialAudit } from '../services/spatialEngine';
import type {
  ApiSourceStates,
  PermitCollection,
  ProtectedZoneCollection,
} from '../types';

interface UseSpatialAuditResult {
  loading: boolean;
  error: string | null;
  /** Full habitat set (all NGO layers); filter client-side for display/audit */
  protectedZones: ProtectedZoneCollection | null;
  /** Base permits (geometry + attrs); re-annotate when NGO filter changes */
  permits: PermitCollection | null;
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

  return { loading, error, protectedZones, permits, sources };
}
