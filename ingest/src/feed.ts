// The ranked feed the map reads: one JSON file with the notices worth opening first, rebuilt after each nightly score.
// The map is a static site and cannot reach the database, so this file is the hand-over. It holds public data only.
import type { Db } from './db';
import { loadRanked, reasonsFor, typeName } from './digest';
import { SCORE_VERSION } from './score';

export interface FeedItem {
  id: string;
  /** Village and municipality, e.g. "Kadaka küla, Lääneranna vald". */
  place: string;
  county: string | null;
  lat: number | null;
  lon: number | null;
  areaHa: number | null;
  /** English felling type, e.g. "Clear-cutting". */
  type: string;
  approved: string;
  /** Estimate: 30 days from approval, see the digest for the basis. */
  daysLeft: number | null;
  rank: number;
  sensitivity: string | null;
  /** Plain sentences, the same ones the weekly list uses. */
  reasons: string[];
  /** Crosses the nesting season and the decision text sets no nesting condition. */
  nestingGap: boolean;
  /** Designated areas the notice lies inside, e.g. "Natura 2000: Kivikupitsa loodusala". */
  inside: string[];
  /** Within a sea-shore zone. */
  nearShore: boolean;
  /** Inside a designated area of 10 ha or more that is already densely covered by notices. */
  denseArea: boolean;
  /** At least half of the notice is old conifer forest (100 years or more). */
  oldConifer: boolean;
}

export interface Feed {
  generatedAt: string;
  windowDays: number;
  /** Score version the ranks come from. */
  formula: string;
  coverage: { notices: number; scored: number; open: number };
  items: FeedItem[];
}

export interface FeedOptions { days?: number; limit?: number }

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export async function buildFeed(db: Db, o: FeedOptions = {}): Promise<Feed> {
  const days = o.days ?? 30;
  const limit = Math.max(1, Math.min(o.limit ?? 400, 2000));
  const { cov, rows } = await loadRanked(db, { days });
  return {
    generatedAt: new Date().toISOString(),
    windowDays: days,
    formula: SCORE_VERSION,
    coverage: cov,
    items: rows.slice(0, limit).map((r) => ({
      id: r.id,
      place: [r.settlement, r.municipality].filter(Boolean).join(', ') || r.county || 'unknown place',
      county: r.county,
      lat: r.lat,
      lon: r.lon,
      areaHa: r.area_ha,
      type: typeName(r.types),
      approved: r.approved,
      daysLeft: r.days_left,
      rank: r.rank,
      sensitivity: r.sensitivity,
      reasons: reasonsFor(r),
      nestingGap: Boolean(r.spans_nesting_season && r.missing_condition),
      inside: strings(r.inside),
      nearShore: strings(r.shore).length > 0,
      denseArea: (r.concentration_points ?? 0) > 0,
      oldConifer: (r.conifer100 ?? 0) >= 0.5,
    })),
  };
}
