import type { AuditQuery } from '../config/regions';
import type { SpatialAuditResult } from '../types';

// v6: the window is now part of the request; results cached under v5 hold only the newest 120 notices.
const PREFIX = 'eko-guard-audit-v6:';
const TTL_MS = 12 * 60 * 1000;

function cacheKey(query: AuditQuery): string {
  return `${PREFIX}${query.regionId}:${query.dateWindowId}`;
}

export function readAuditCache(query: AuditQuery): SpatialAuditResult | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(query));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; result: SpatialAuditResult };
    if (!parsed?.result || Date.now() - parsed.savedAt > TTL_MS) {
      sessionStorage.removeItem(cacheKey(query));
      return null;
    }
    return parsed.result;
  } catch {
    return null;
  }
}

export function writeAuditCache(query: AuditQuery, result: SpatialAuditResult): void {
  try {
    sessionStorage.setItem(
      cacheKey(query),
      JSON.stringify({ savedAt: Date.now(), result }),
    );
  } catch {
    // Quota / private mode — ignore
  }
}
