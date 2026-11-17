/**
 * Imagery behind the map. Checked 2026-11-04: all tile URLs below answer with CORS open.
 *
 * - Esri World Imagery: 0.2 m over Estonia (2023), no key. Esri's terms for direct tile use on a public site are
 *   unclear and it could ask for a key; get written confirmation before a public launch.
 * - Land Board (Maa- ja Ruumiamet) orthophoto: official, 2023–24 flights, free. The agency plans to publish a
 *   lower-resolution, delayed public tier and require a login for sharper imagery, so do not rely on it alone.
 *   Native zoom stops at 18 (level 19 answers 404), so Leaflet scales level 18 up.
 */
export type BasemapId = 'esri' | 'maaamet';

export interface Basemap {
  id: BasemapId;
  label: string;
  hint: string;
  url: string;
  maxNativeZoom: number;
  attribution: string;
}

export const BASEMAPS: Basemap[] = [
  {
    id: 'esri',
    label: 'Satellite',
    hint: 'Esri World Imagery, about 0.2 m, 2023',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxNativeZoom: 19,
    attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
  },
  {
    id: 'maaamet',
    label: 'Estonian aerial',
    hint: 'Land Board orthophoto, 2023–24. Access rules may change.',
    // WMTS order is row then column, so {y}/{x}
    url: 'https://tiles.maaamet.ee/tm/wmts/1.0.0/foto/default/GMC/{z}/{y}/{x}.jpg',
    maxNativeZoom: 18,
    attribution: 'Aluskaart © Maa- ja Ruumiamet',
  },
];

export const DEFAULT_BASEMAP: BasemapId = 'esri';

/**
 * Place names and borders over the imagery. Carto's free label tiles (voyager and dark) now return an
 * "API key required" watermark instead of labels (checked 2026-11-04), so labels come from Esri's reference layer,
 * which is drawn for use over imagery. Same terms caveat as the Esri imagery above.
 */
export const LABELS_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places_Alternate/MapServer/tile/{z}/{y}/{x}';
export const LABELS_ATTRIBUTION = 'Labels © Esri';

/** Layers drawn over the imagery for the selected permit. */
export type OverlayKey =
  | 'dots' | 'nesting' | 'water' | 'oldstands' | 'greennetwork' | 'trails' | 'homes';

/** The Layers menu is grouped, so the kinds of layer do not read as one long list. */
export type OverlayGroup = 'nearby' | 'context';

export const OVERLAY_GROUPS: { id: OverlayGroup; label: string; hint?: string }[] = [
  { id: 'nearby', label: 'Nearby activity' },
  { id: 'context', label: 'Context', hint: 'Public registers, within 2–5 km' },
];

export const OVERLAYS: {
  key: OverlayKey;
  group: OverlayGroup;
  label: string;
  color: string;
  hint: string;
  /** One short line shown under the label, for layers whose colours need explaining (tooltips do not work on phones). */
  desc?: string;
  /** Colour key shown under the label when one layer draws more than one colour. */
  legend?: { color: string; text: string }[];
}[] = [
  { key: 'dots', group: 'nearby', label: 'Notices, mining, peat, species', color: '#b45309', hint: 'Nearby notices, clearcuts, mining, peat and species records' },
  {
    key: 'nesting',
    group: 'context',
    label: 'Bird nesting season',
    color: '#e11d48',
    hint: 'Metsaregister nesting-peace matrix, within 2 km. Colour comes from site type and stand age, not from observed nests',
    desc: 'Rules for 15 Apr–15 Jul. Predicted from stand type and age, not from seen nests',
    legend: [
      { color: '#e11d48', text: 'Red: many birds expected; no felling then unless nesting is ruled out' },
      { color: '#facc15', text: 'Yellow: some expected; a nesting check is needed first' },
    ],
  },
  { key: 'water', group: 'context', label: 'Water and shore', color: '#38bdf8', hint: 'Lake and river shore zones, and the sea-shore building ban and restriction zones (Keskkonnaamet)' },
  { key: 'oldstands', group: 'context', label: 'Old pine and spruce (100+ yr)', color: '#b45309', hint: 'Metsaregister stands of pine or spruce aged 100 years or more, within 2 km. A January 2025 snapshot: stands cut since then are not shown' },
  { key: 'greennetwork', group: 'context', label: 'Green network (general plans)', color: '#a3e635', hint: 'Green network areas and corridors from municipal general plans. Not every plan is in the public data, and county-plan networks are not public, so a blank map does not mean no green network' },
  { key: 'trails', group: 'context', label: 'Trails and recreation', color: '#c026d3', hint: 'RMK recreation sites, RMK hiking trails, health trails, and recreation areas in general plans' },
  { key: 'homes', group: 'context', label: 'Buildings counted for the rank', color: '#f59e0b', hint: 'Buildings in the Land Board register inside the 1 km square around the permit that the rank counts (10 or more add points). Today\'s register, so a house built after the notice also shows' },
];

export type OverlayToggles = Record<OverlayKey, boolean>;
export const DEFAULT_OVERLAYS: OverlayToggles = {
  dots: true,
  // Context layers start off; opening a permit turns on the ones behind its rank (see layersForRank).
  nesting: false,
  water: false,
  oldstands: false,
  greennetwork: false,
  trails: false,
  homes: false,
};

const STORAGE_KEY = 'eko-guard-basemap';

export function loadBasemap(): BasemapId {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return BASEMAPS.some((b) => b.id === v) ? (v as BasemapId) : DEFAULT_BASEMAP;
  } catch {
    return DEFAULT_BASEMAP; // private mode or blocked storage
  }
}

export function saveBasemap(id: BasemapId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* the choice just will not be remembered */
  }
}

/** Which map layer shows the evidence behind a rank reason (triageRank part key). Reasons not listed have no layer of
 * their own; the protected-area outlines behind "Inside designated areas" are always drawn in detail view. */
export const REASON_LAYER: Partial<Record<string, OverlayKey>> = {
  pressure: 'dots',
  nesting: 'nesting',
  oldstands: 'oldstands',
  seashore: 'water',
  homes: 'homes',
  recreation: 'trails',
  greennetwork: 'greennetwork',
};

/** The layers to show for a permit: nearby activity, plus every layer behind a reason that adds points. */
export function layersForRank(parts: { key: string; points: number }[]): OverlayToggles {
  const on: OverlayToggles = { ...DEFAULT_OVERLAYS, dots: true };
  for (const p of parts) {
    const layer = REASON_LAYER[p.key];
    if (layer && p.points > 0) on[layer] = true;
  }
  return on;
}
