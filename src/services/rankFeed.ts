import { OTHER_WORK_CODE, WORK_TYPE_LABELS, type WorkCodeFilterId } from '../config/fellingTypes';
import type { HabitatLayerId } from '../types';
import { ZONE_LABEL } from './triageRank';

// The ranked list that `ingest feed` writes: what to look at first, with the reasons. A static file, so the map keeps
// working without a database. The order is a work list, not a measure of risk and not a finding that a notice is unlawful.

export interface RankFeedItem {
  id: string;
  /** Village and municipality, e.g. "Kadaka küla, Lääneranna vald". */
  place: string;
  county: string | null;
  lat: number | null;
  lon: number | null;
  areaHa: number | null;
  type: string;
  approved: string;
  /** Estimate: 30 days from approval. */
  daysLeft: number | null;
  rank: number;
  sensitivity: string | null;
  reasons: string[];
  nestingGap: boolean;
  /** e.g. "Natura 2000: Kivikupitsa loodusala". */
  inside: string[];
  nearShore: boolean;
  denseArea: boolean;
  oldConifer: boolean;
}

export interface RankFeed {
  generatedAt: string;
  windowDays: number;
  formula: string;
  coverage: { notices: number; scored: number; open: number };
  items: RankFeedItem[];
}

const FEED_URL = '/rank-feed.json';

function isFeed(x: unknown): x is RankFeed {
  const f = x as Partial<RankFeed> | null;
  return Boolean(f && Array.isArray(f.items) && f.coverage && typeof f.generatedAt === 'string');
}

/** null when there is no feed (not built yet, or not deployed): the map then shows the habitat list alone. */
export async function fetchRankFeed(signal?: AbortSignal): Promise<RankFeed | null> {
  try {
    const response = await fetch(FEED_URL, { cache: 'no-cache', signal });
    if (!response.ok) return null;
    // A dev server answers an unknown path with index.html and status 200: json() then throws and we return null.
    const json: unknown = await response.json();
    return isFeed(json) ? json : null;
  } catch {
    return null;
  }
}

export interface FeedFilter {
  county: string | null;
  nestingGap: boolean;
  /** Only notices inside a protected or designated area (of the kinds in `zoneKinds`). */
  insideOnly: boolean;
  /** Seven days or less left to challenge. */
  urgent: boolean;
  /** Felling types to keep; null keeps all. */
  workCodes: ReadonlySet<WorkCodeFilterId> | null;
  /** Protected-area kinds that count for `insideOnly`; null counts all. */
  zoneKinds: ReadonlySet<HabitatLayerId> | null;
}

export const NO_FILTER: FeedFilter = { county: null, nestingGap: false, insideOnly: false, urgent: false, workCodes: null, zoneKinds: null };

const TYPE_TO_CODE: Record<string, WorkCodeFilterId> = Object.fromEntries(
  Object.entries(WORK_TYPE_LABELS).map(([code, label]) => [/\((.*)\)/.exec(label)?.[1] ?? label, code as WorkCodeFilterId]),
);
/** The list stores the felling type by name ("Clear-cutting"); unknown codes ("SR") count as Other. */
export const workCodeOf = (i: RankFeedItem): WorkCodeFilterId => TYPE_TO_CODE[i.type] ?? OTHER_WORK_CODE;

const LABEL_TO_KIND: Record<string, HabitatLayerId> = Object.fromEntries(
  Object.entries(ZONE_LABEL).map(([kind, label]) => [label, kind as HabitatLayerId]),
);
/** "bird area: Haanja linnuala" → 'birds'. */
export const zoneKindOf = (label: string): HabitatLayerId | null => LABEL_TO_KIND[label.split(':')[0].trim()] ?? null;

const insideKinds = (i: RankFeedItem, kinds: ReadonlySet<HabitatLayerId> | null) =>
  kinds == null ? i.inside.length > 0 : i.inside.some((l) => {
    const k = zoneKindOf(l);
    return k != null && kinds.has(k);
  });

export function filterFeed(items: RankFeedItem[], f: FeedFilter): RankFeedItem[] {
  return items.filter(
    (i) =>
      (f.county == null || i.county === f.county) &&
      (!f.nestingGap || i.nestingGap) &&
      (!f.insideOnly || insideKinds(i, f.zoneKinds)) &&
      (!f.urgent || (i.daysLeft != null && i.daysLeft > 0 && i.daysLeft <= 7)) &&
      (f.workCodes == null || f.workCodes.has(workCodeOf(i))),
  );
}

export interface RankGroup {
  place: string;
  county: string | null;
  /** Highest rank first. */
  items: RankFeedItem[];
  best: RankFeedItem;
  areaHa: number;
  /** Fewest days left among the notices, or null when none is known. */
  soonest: number | null;
}

/** Notices in one village are usually neighbouring plots with one story: list the place once. Keeps the rank order. */
export function groupByPlace(items: RankFeedItem[]): RankGroup[] {
  const byPlace = new Map<string, RankFeedItem[]>();
  for (const i of items) byPlace.set(i.place, [...(byPlace.get(i.place) ?? []), i]);
  return [...byPlace.entries()].map(([place, g]) => {
    const days = g.map((i) => i.daysLeft).filter((d): d is number => d != null);
    return {
      place,
      county: g[0].county,
      items: g,
      best: g[0],
      areaHa: Math.round(g.reduce((s, i) => s + (i.areaHa ?? 0), 0) * 10) / 10,
      soonest: days.length ? Math.min(...days) : null,
    };
  });
}

/**
 * How strongly to draw a rank. Only a display band for a work list, not a risk class. Score v6 adds points, so the
 * "next" band moved from 10 to 11 to keep the same share of random notices (48 random notices: 4% reach 13, 8% reach 11).
 */
export type RankBand = 'first' | 'next' | 'later';
export function rankBand(rank: number): RankBand {
  return rank >= 13 ? 'first' : rank >= 11 ? 'next' : 'later';
}

export interface Chip {
  key: string;
  label: string;
}

/** "bird area: Põhja-Liivimaa linnuala" -> "Bird area". The name is in the reasons; the chip only says what kind. */
function areaKind(inside: string): string {
  const kind = inside.split(':')[0].trim();
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

/** Short labels for the card, most telling first, at most `max`. */
export function reasonChips(i: RankFeedItem, max = 4): Chip[] {
  const chips: Chip[] = [];
  const seen = new Set<string>();
  for (const a of i.inside) {
    const label = areaKind(a);
    if (!seen.has(label)) {
      seen.add(label);
      chips.push({ key: `in:${label}`, label });
    }
  }
  if (i.nestingGap) chips.push({ key: 'nesting', label: 'No nesting condition' });
  if (i.denseArea) chips.push({ key: 'dense', label: 'Dense area' });
  if (i.nearShore) chips.push({ key: 'shore', label: 'Sea-shore zone' });
  if (i.oldConifer) chips.push({ key: 'conifer', label: 'Old conifer' });
  return chips.slice(0, max);
}

/** "24 d", or "closed". The days are an estimate from approval, so the tooltip says so. */
export function daysLabel(daysLeft: number | null): string | null {
  if (daysLeft == null) return null;
  return daysLeft <= 0 ? 'closed' : `${daysLeft} d`;
}
