import { useCallback, useEffect, useState } from 'react';

import type { AuditQuery } from '../config/regions';
import { runSpatialAudit } from '../services/spatialEngine';
import type {
  ApiSourceStates,
  PermitCollection,
  ProtectedZoneCollection,
} from '../types';

interface UseSpatialAuditResult {
  loading: boolean;
  error: string | null;
  protectedZones: ProtectedZoneCollection | null;
  permits: PermitCollection | null;
  sources: ApiSourceStates;
  /** Last successful load timestamp */
  lastSyncedAt: number | null;
  refresh: () => void;
}

const INITIAL_SOURCES: ApiSourceStates = {
  metsaregister: 'loading',
  eelis: 'loading',
};

export function useSpatialAudit(
  query: AuditQuery,
  options?: { pollMs?: number | null },
): UseSpatialAuditResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [protectedZones, setProtectedZones] = useState<ProtectedZoneCollection | null>(null);
  const [permits, setPermits] = useState<PermitCollection | null>(null);
  const [sources, setSources] = useState<ApiSourceStates>(INITIAL_SOURCES);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        setSources(INITIAL_SOURCES);
        const result = await runSpatialAudit(query);
        if (cancelled) return;
        setProtectedZones(result.protectedZones);
        setPermits(result.permits);
        setSources(result.sources);
        setLastSyncedAt(Date.now());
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
  }, [query.regionId, query.dateWindowId, tick]);

  useEffect(() => {
    const pollMs = options?.pollMs;
    if (!pollMs || pollMs < 15_000) return;
    const id = window.setInterval(() => setTick((t) => t + 1), pollMs);
    return () => window.clearInterval(id);
  }, [options?.pollMs]);

  return {
    loading,
    error,
    protectedZones,
    permits,
    sources,
    lastSyncedAt,
    refresh,
  };
}
