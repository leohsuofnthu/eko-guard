import { useCallback, useEffect, useRef, useState } from 'react';

import { HABITAT_LAYER_BY_ID } from '../config/habitatLayers';
import type { AuditQuery } from '../config/regions';
import { readAuditCache, writeAuditCache } from '../services/auditCache';
import { runSpatialAuditProgressive } from '../services/spatialEngine';
import type {
  ApiSourceStates,
  PermitCollection,
  PermitCoverage,
  ProtectedZoneCollection,
} from '../types';

export interface AuditLoadProgress {
  percent: number;
  label: string;
}

interface UseSpatialAuditResult {
  loading: boolean;
  /** True while habitats / conflict pass still running after permits arrived */
  enriching: boolean;
  progress: AuditLoadProgress | null;
  error: string | null;
  protectedZones: ProtectedZoneCollection | null;
  permits: PermitCollection | null;
  /** The newest `shown` of `total` notices in the chosen window; null while unknown. */
  permitCoverage: PermitCoverage | null;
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
  const [progress, setProgress] = useState<AuditLoadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [protectedZones, setProtectedZones] =
    useState<ProtectedZoneCollection | null>(null);
  const [permits, setPermits] = useState<PermitCollection | null>(null);
  const [permitCoverage, setPermitCoverage] = useState<PermitCoverage | null>(null);
  const [sources, setSources] = useState<ApiSourceStates>(IDLE_SOURCES);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  // The tick the last load ran for: a new tick means Refresh or a poll asked for fresh data; the same tick means only
  // the area or window changed, and a fresh cached result is then enough.
  const loadedTick = useRef(-1);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function load() {
      const isRefresh = loadedTick.current !== -1 && loadedTick.current !== tick;
      loadedTick.current = tick;
      try {
        setError(null);

        const cached = readAuditCache(query);
        const softRefresh = Boolean(cached);
        if (cached && !cancelled) {
          setProtectedZones(cached.protectedZones);
          setPermits(cached.permits);
          setPermitCoverage(cached.permitCoverage ?? null);
          setSources(cached.sources);
          setLastSyncedAt(Date.now());
          setHasLoadedOnce(true);
          setLoading(false);
          setEnriching(false);
          setProgress(null);
          if (!isRefresh) return; // fresh enough: only Refresh or a poll checks again
        } else {
          setLoading(true);
          setPermitCoverage(null); // the note about the previous window must not stay up while the new one loads
          setSources({ metsaregister: 'loading', eelis: 'loading' });
          setProgress({ percent: 4, label: 'Starting spatial audit…' });
        }

        setEnriching(true);

        const result = await runSpatialAuditProgressive(query, (event) => {
          if (cancelled) return;

          if (event.stage === 'permits') {
            setPermits(event.permits);
            setPermitCoverage(event.permitCoverage);
            setProtectedZones((prev) => prev ?? EMPTY_ZONES);
            setSources((prev) => ({
              ...prev,
              metsaregister: event.metsaregister,
              eelis: prev.eelis === 'idle' ? 'loading' : prev.eelis,
            }));
            setHasLoadedOnce(true);
            setLoading(false);
            if (!softRefresh) {
              setProgress({
                percent: 42,
                label: 'Permits ready — loading EELIS habitats…',
              });
            }
            return;
          }

          if (softRefresh) return;

          if (event.stage === 'start') {
            setProgress({
              percent: 8,
              label: 'Fetching Metsaregister permits…',
            });
          } else if (event.stage === 'habitats') {
            const layerLabel =
              HABITAT_LAYER_BY_ID[event.layerId]?.label ?? event.layerId;
            const pct = 42 + Math.round((event.done / event.total) * 50);
            setProgress({
              percent: Math.min(pct, 92),
              label: `Habitats ${event.done}/${event.total}: ${layerLabel}`,
            });
          } else if (event.stage === 'complete') {
            setProgress({ percent: 100, label: 'Audit complete' });
          }
        });

        if (cancelled) return;
        setProtectedZones(result.protectedZones);
        setPermits(result.permits);
        setPermitCoverage(result.permitCoverage ?? null);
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
          window.setTimeout(() => {
            if (!cancelled) setProgress(null);
          }, 400);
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
    progress,
    error,
    protectedZones,
    permits,
    permitCoverage,
    sources,
    lastSyncedAt,
    hasLoadedOnce,
    refresh,
  };
}
