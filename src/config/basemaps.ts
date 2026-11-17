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
  | 'trees' | 'open_notice' | 'open_free' | 'outlines' | 'dots' | 'nesting' | 'roads' | 'water' | 'oldstands' | 'seashore' | 'greennetwork' | 'trails' | 'homes';

/** The Layers menu is grouped, so three kinds of layer do not read as one long list. */
export type OverlayGroup = 'satellite' | 'nearby' | 'context';

export const OVERLAY_GROUPS: { id: OverlayGroup; label: string; hint?: string }[] = [
  { id: 'satellite', label: 'Satellite check' },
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
  needsSatellite: boolean;
}[] = [
  { key: 'trees', group: 'satellite', label: 'Still forest', color: '#46eb64', hint: 'Forest that still has trees on the image date', desc: 'Trees on the latest satellite image', needsSatellite: true },
  { key: 'open_notice', group: 'satellite', label: 'Cleared, with a notice', color: '#ff8c00', hint: 'Open land within a forest notice since 2018: most likely cut', desc: 'No trees, inside a felling notice since 2018: most likely that felling', needsSatellite: true },
  { key: 'open_free', group: 'satellite', label: 'Cleared, no notice', color: '#ff1e3c', hint: 'Older cuts, meadows, bog edges, or model errors', desc: 'No trees and no notice since 2018: an older cut, meadow, bog or model error. Worth a look', needsSatellite: true },
  { key: 'outlines', group: 'satellite', label: 'Notice outlines', color: '#fff000', hint: 'Valid and archived Metsaregister notices', desc: 'Every felling notice since 2018, valid or archived', needsSatellite: true },
  { key: 'dots', group: 'nearby', label: 'Notices, mining, peat, species', color: '#b45309', hint: 'Nearby notices, clearcuts, mining, peat and species records', needsSatellite: false },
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
    needsSatellite: false,
  },
  { key: 'roads', group: 'context', label: 'Roads and tracks', color: '#cbd5e1', hint: 'Land Board ETAK roads. New forest roads are not in public data', needsSatellite: false },
  { key: 'water', group: 'context', label: 'Shore and water zones', color: '#38bdf8', hint: 'Shore restriction and water protection zones', needsSatellite: false },
  { key: 'oldstands', group: 'context', label: 'Old pine and spruce (100+ yr)', color: '#b45309', hint: 'Metsaregister stands of pine or spruce aged 100 years or more, within 2 km. A January 2025 snapshot: stands cut since then are not shown', needsSatellite: false },
  { key: 'seashore', group: 'context', label: 'Sea-shore zones', color: '#0284c7', hint: 'Sea-shore building ban, restriction and water-protection zones (Keskkonnaamet). Drawn when they reach into the radius', needsSatellite: false },
  { key: 'greennetwork', group: 'context', label: 'Green network (general plans)', color: '#a3e635', hint: 'Green network areas and corridors from municipal general plans. Not every plan is in the public data, and county-plan networks are not public, so a blank map does not mean no green network', needsSatellite: false },
  { key: 'trails', group: 'context', label: 'Trails and recreation', color: '#c026d3', hint: 'RMK recreation sites, RMK hiking trails, health trails, and recreation areas in general plans', needsSatellite: false },
  { key: 'homes', group: 'context', label: 'Buildings counted for the rank', color: '#f59e0b', hint: 'Buildings in the Land Board register inside the 1 km square around the permit that the rank counts (10 or more add points). Today\'s register, so a house built after the notice also shows', needsSatellite: false },
];

export type OverlayToggles = Record<OverlayKey, boolean>;
export const DEFAULT_OVERLAYS: OverlayToggles = {
  trees: true,
  open_notice: true,
  open_free: true,
  outlines: true,
  dots: true,
  // Context layers start off: they sit on top of the imagery and the satellite colours.
  nesting: false,
  roads: false,
  water: false,
  oldstands: false,
  seashore: false,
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
