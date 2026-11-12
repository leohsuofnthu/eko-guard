// The area report that `ingest areas` writes (public/areas.json): for every designated area, how much of it is under
// felling notices and how fast that is changing. Shared by the pipeline (which computes it) and the map (which shows it).
// A notice counts for an area when its centre lies inside, and it counts whole, so the shares are upper-end figures.

export const AREA_FIRST_YEAR = 2018;
/** Estimate used across the project: 30 days from approval. Check the real date in the decision. */
export const CHALLENGE_DAYS = 30;
const DAY_MS = 86_400_000;

export interface AreaNotice {
  id: string;
  /** YYYY-MM-DD */
  approved: string;
  /** English felling type, e.g. "Clear-cutting". */
  type: string;
  areaHa: number | null;
}

export interface AreaEntry {
  /** The register's own code (kr_kood) when it has one. */
  id: string;
  name: string;
  layerId: string;
  /** "compensation area", "protected area", "Natura 2000", "conservation zone", "bird area". */
  kind: string;
  ha: number;
  lat: number;
  lon: number;
  /** County most of its notices lie in; null when it has none. */
  county: string | null;
  /** Notices approved since 2018, in ha and as a share of the area (at most 1). */
  ha2018: number;
  share2018: number;
  /** The last 12 months and the 12 months before that, in ha. */
  ha12m: number;
  haPrev12m: number;
  /** Notices approved in the last 90 days. */
  n90: number;
  /** Ha of notices per calendar year, from AREA_FIRST_YEAR to the year the report was made. */
  years: number[];
  /** Notices approved in the last 60 days, newest first, at most 8. */
  recent: AreaNotice[];
  /** Other designations with the same outline, e.g. "Natura 2000: Haanja loodusala". Listed once, under the first. */
  also?: string[];
}

export interface AreaReport {
  generatedAt: string;
  firstYear: number;
  /** Areas of the five layers that were measured, including those left out for having no notices. */
  measured: number;
  areas: AreaEntry[];
}

export interface NoticePoint {
  areaHa: number;
  /** Approval date in ms. */
  t: number;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** The numbers of one area from the notices whose centre lies inside it. Pure, so it can be tested without a database. */
export function summariseNotices(
  areaHa: number,
  notices: NoticePoint[],
  now: number,
): Pick<AreaEntry, 'ha2018' | 'share2018' | 'ha12m' | 'haPrev12m' | 'n90' | 'years'> {
  const lastYear = new Date(now).getUTCFullYear();
  const years = new Array<number>(lastYear - AREA_FIRST_YEAR + 1).fill(0);
  let ha2018 = 0;
  let ha12m = 0;
  let haPrev12m = 0;
  let n90 = 0;
  for (const n of notices) {
    if (!Number.isFinite(n.t) || n.t > now) continue;
    const y = new Date(n.t).getUTCFullYear();
    if (y < AREA_FIRST_YEAR) continue;
    ha2018 += n.areaHa;
    years[y - AREA_FIRST_YEAR] += n.areaHa;
    const age = now - n.t;
    if (age <= 365 * DAY_MS) ha12m += n.areaHa;
    else if (age <= 730 * DAY_MS) haPrev12m += n.areaHa;
    if (age <= 90 * DAY_MS) n90 += 1;
  }
  return {
    ha2018: round1(ha2018),
    share2018: areaHa > 0 ? Math.min(1, Math.round((ha2018 / areaHa) * 1000) / 1000) : 0,
    ha12m: round1(ha12m),
    haPrev12m: round1(haPrev12m),
    n90,
    years: years.map(round1),
  };
}

export type Trend = 'rising' | 'falling' | 'steady' | 'quiet';

/** The last 12 months against the 12 before. Under 1 ha in both is "quiet": too little to call a direction. */
export function trendOf(a: Pick<AreaEntry, 'ha12m' | 'haPrev12m'>): Trend {
  if (a.ha12m < 1 && a.haPrev12m < 1) return 'quiet';
  if (a.ha12m >= a.haPrev12m * 1.25 && a.ha12m - a.haPrev12m >= 1) return 'rising';
  if (a.ha12m <= a.haPrev12m * 0.75 && a.haPrev12m - a.ha12m >= 1) return 'falling';
  return 'steady';
}

export type AreaSort = 'active' | 'share' | 'rising';

export function sortAreas(areas: AreaEntry[], by: AreaSort): AreaEntry[] {
  const key: Record<AreaSort, (a: AreaEntry) => number> = {
    active: (a) => a.n90 * 1000 + a.ha12m,
    share: (a) => a.share2018 * 1e6 + a.ha2018,
    rising: (a) => a.ha12m - a.haPrev12m,
  };
  return [...areas].sort((x, y) => key[by](y) - key[by](x) || x.name.localeCompare(y.name));
}

export interface AreaFilter {
  text: string;
  layerId: string | null;
  county: string | null;
}

export function filterAreas(areas: AreaEntry[], f: AreaFilter): AreaEntry[] {
  const text = f.text.trim().toLowerCase();
  return areas.filter(
    (a) =>
      (f.layerId == null || a.layerId === f.layerId) &&
      (f.county == null || a.county === f.county) &&
      (text === '' || a.name.toLowerCase().includes(text)),
  );
}

/** Days left to challenge a notice, estimated from its approval date; 0 or less means the window has closed. */
export function daysLeft(approved: string, now: number): number {
  const t = Date.parse(`${approved}T00:00:00Z`);
  return Number.isFinite(t) ? CHALLENGE_DAYS - Math.floor((now - t) / DAY_MS) : 0;
}

/** Recent notices of an area approved after the day the reader last looked (YYYY-MM-DD); all of them when never. */
export function newSince(area: Pick<AreaEntry, 'recent'>, lastSeen: string | undefined): number {
  return lastSeen ? area.recent.filter((n) => n.approved > lastSeen).length : area.recent.length;
}

/** The feed a reader can subscribe to for one area; the pipeline writes it next to the report. */
export const areaFeedPath = (id: string) => `/feeds/area-${id.replace(/[^A-Za-z0-9_-]/g, '_')}.xml`;

const FEED_URL = '/areas.json';

function isReport(x: unknown): x is AreaReport {
  const r = x as Partial<AreaReport> | null;
  return Boolean(r && Array.isArray(r.areas) && typeof r.generatedAt === 'string');
}

/** null when there is no report (not built or not deployed): the map then has no Areas tab. */
export async function fetchAreaReport(signal?: AbortSignal): Promise<AreaReport | null> {
  try {
    const response = await fetch(FEED_URL, { cache: 'no-cache', signal });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    return isReport(json) ? json : null;
  } catch {
    return null;
  }
}
