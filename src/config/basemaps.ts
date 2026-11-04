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

/** Layers drawn over the imagery for the selected permit. The first four come from the satellite check. */
export type OverlayKey = 'trees' | 'open_notice' | 'open_free' | 'outlines' | 'dots';

export const OVERLAYS: { key: OverlayKey; label: string; color: string; hint: string; needsSatellite: boolean }[] = [
  { key: 'trees', label: 'Trees now', color: '#46eb64', hint: 'Forest that still has trees on the image date', needsSatellite: true },
  { key: 'open_notice', label: 'No trees, inside a notice', color: '#ff8c00', hint: 'Open land within a forest notice since 2018: most likely cut', needsSatellite: true },
  { key: 'open_free', label: 'No trees, no notice', color: '#ff1e3c', hint: 'Older cuts, meadows, bog edges, or model errors', needsSatellite: true },
  { key: 'outlines', label: 'Notice outlines (2018 on)', color: '#fff000', hint: 'Valid and archived Metsaregister notices', needsSatellite: true },
  { key: 'dots', label: 'Nearby activity dots', color: '#b45309', hint: 'Notices, clearcuts, mining, peat and species records', needsSatellite: false },
];

export type OverlayToggles = Record<OverlayKey, boolean>;
export const DEFAULT_OVERLAYS: OverlayToggles = { trees: true, open_notice: true, open_free: true, outlines: true, dots: true };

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
