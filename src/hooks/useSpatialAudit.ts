import { useCallback, useEffect, useState } from 'react';

import type { AuditQuery } from '../config/regions';
import { readAuditCache, writeAuditCache } from '../services/auditCache';
import { runSpatialAuditProgressive } from '../services/spatialEngine';
import type {
  ApiSourceStates,
  PermitCollection,
  ProtectedZoneCollection,
} from '../types';

interface UseSpatialAuditResult {
  loading: boolean;
  /** True while habitats / conflict pass still running after permits arrived */
  enriching: boolean;
  error: string | null;
  protectedZones: ProtectedZoneCollection | null;
  permits: PermitCollection | null;
  sources: ApiSourceStates;
  lastSyncedAt: number | null;
  hasLoadedOnce: boolean;
  refresh: () => void;
}

const IDLE_SOURCES: ApiSourceStates = {
  metsaregister: 'idle',
  eelis: 'idle',
};

const EMPTY_ZONES: ProtectedZoneCollection = {
  type: 'FeatureCollection',
  features: [],
};

export function useSpatialAudit(
  query: AuditQuery,
  options?: {
    pollMs?: number | null;
    enabled?: boolean;
  },
): UseSpatialAuditResult {
  const enabled = options?.enabled ?? true;
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [protectedZones, setProtectedZones] =
    useState<ProtectedZoneCollection | null>(null);
  const [permits, setPermits] = useState<PermitCollection | null>(null);
  const [sources, setSources] = useState<ApiSourceStates>(IDLE_SOURCES);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function load() {
      try {
        setError(null);

        const cached = readAuditCache(query);
        if (cached && !cancelled) {
          setProtectedZones(cached.protectedZones);
          setPermits(cached.permits);
          setSources(cached.sources);
          setLastSyncedAt(Date.now());
          setHasLoadedOnce(true);
          setLoading(false);
          setEnriching(false);
          // Soft refresh in background below
        } else {
          setLoading(true);
          setSources({ metsaregister: 'loading', eelis: 'loading' });
        }

        setEnriching(true);

        const result = await runSpatialAuditProgressive(query, (event) => {
          if (cancelled) return;
          if (event.stage === 'permits') {
            setPermits(event.permits);
            setProtectedZones((prev) => prev ?? EMPTY_ZONES);
            setSources((prev) => ({
              ...prev,
              metsaregister: event.metsaregister,
              eelis: prev.eelis === 'idle' ? 'loading' : prev.eelis,
            }));
            setHasLoadedOnce(true);
            setLoading(false);
          }
        });

        if (cancelled) return;
        setProtectedZones(result.protectedZones);
        setPermits(result.permits);
        setSources(result.sources);
        setLastSyncedAt(Date.now());
        setHasLoadedOnce(true);
        writeAuditCache(query, result);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Spatial audit failed');
        setSources((prev) => ({
          metsaregister:
            prev.metsaregister === 'live' || prev.metsaregister === 'fallback'
              ? prev.metsaregister
              : 'error',
          eelis:
            prev.eelis === 'live' || prev.eelis === 'fallback'
              ? prev.eelis
              : 'error',
        }));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setEnriching(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [enabled, query.regionId, query.dateWindowId, tick]);

  useEffect(() => {
    if (!enabled) return;
    const pollMs = options?.pollMs;
    if (!pollMs || pollMs < 15_000) return;
    const id = window.setInterval(() => setTick((t) => t + 1), pollMs);
    return () => window.clearInterval(id);
  }, [enabled, options?.pollMs]);

  return {
    loading,
    enriching,
    error,
    protectedZones,
    permits,
    sources,
    lastSyncedAt,
    hasLoadedOnce,
    refresh,
  };
}
