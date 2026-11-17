import type { AuditQuery } from '../config/regions';
import type { SpatialAuditResult } from '../types';

/**
 * Finished audits, kept in memory for this tab. A window switched back to within TTL_MS shows at once and is not
 * checked again (only Refresh and watch polling re-run it). In memory rather than sessionStorage: a result is about
 * 9 MB of geometry, so two windows went past the storage quota and caching silently stopped, and keeping the same
 * objects also keeps the per-geometry bounding-box cache in spatialEngine warm.
 */
const TTL_MS = 12 * 60 * 1000;
const MAX_ENTRIES = 6;
const cache = new Map<string, { savedAt: number; result: SpatialAuditResult }>();

const cacheKey = (query: AuditQuery) => `${query.regionId}:${query.dateWindowId}`;

export function readAuditCache(query: AuditQuery): SpatialAuditResult | null {
  const hit = cache.get(cacheKey(query));
  if (!hit) return null;
  if (Date.now() - hit.savedAt > TTL_MS) {
    cache.delete(cacheKey(query));
    return null;
  }
  return hit.result;
}

export function writeAuditCache(query: AuditQuery, result: SpatialAuditResult): void {
  const key = cacheKey(query);
  cache.delete(key);
  cache.set(key, { savedAt: Date.now(), result });
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
}
