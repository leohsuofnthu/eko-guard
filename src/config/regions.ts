/** Named map extents for WFS bbox queries (minLon,minLat,maxLon,maxLat,EPSG:4326). */

export type RegionId =
  | 'karula'
  | 'voru'
  | 'soomaa'
  | 'alam_pedja'
  | 'lahemaa'
  | 'tartu'
  | 'parnu'
  | 'saaremaa'
  | 'south'
  | 'estonia';

export interface RegionPreset {
  id: RegionId;
  label: string;
  hint: string;
  /** WFS bbox fragment including CRS */
  bbox: string;
  center: [number, number];
  zoom: number;
  habitatLimit: number;
}

/**
 * Most notices one request loads, newest first. Measured on the public server (Nov 2026): 1,500 notices took about 3 s
 * and 3.4 MB, so 2,000 is about 4 s and 4.5 MB. Nationally the last 7 days hold about 2,600 notices, 30 days about
 * 7,700 and 90 days about 21,000, which cannot all be drawn at once. When a window holds more, the panel says so.
 */
export const PERMIT_CAP = 2000;

/** Leaflet [[south, west], [north, east]] from region WFS bbox (minLon,minLat,maxLon,maxLat,…). */
export function regionMaxBounds(
  region: RegionPreset,
  padRatio = 0.03,
): [[number, number], [number, number]] {
  const parts = region.bbox.split(',');
  const minLon = Number(parts[0]);
  const minLat = Number(parts[1]);
  const maxLon = Number(parts[2]);
  const maxLat = Number(parts[3]);
  const padLat = Math.max((maxLat - minLat) * padRatio, 0.02);
  const padLon = Math.max((maxLon - minLon) * padRatio, 0.02);
  return [
    [minLat - padLat, minLon - padLon],
    [maxLat + padLat, maxLon + padLon],
  ];
}

/** Floor zoom so the region still fills the frame (slightly below preset zoom). */
export function regionMinZoom(region: RegionPreset): number {
  return Math.max(7, region.zoom - 1);
}

export const REGION_PRESETS: Record<RegionId, RegionPreset> = {
  karula: {
    id: 'karula',
    label: 'Karula',
    hint: 'Demo hotspot',
    bbox: '26.2,57.55,26.85,57.9,EPSG:4326',
    center: [57.7126, 26.505],
    zoom: 12,
    habitatLimit: 40,
  },
  voru: {
    id: 'voru',
    label: 'Võru county',
    hint: 'South-east EE',
    bbox: '26.4,57.4,27.6,58.0,EPSG:4326',
    center: [57.72, 27.0],
    zoom: 10,
    habitatLimit: 60,
  },
  soomaa: {
    id: 'soomaa',
    label: 'Soomaa',
    hint: 'Peatland NP',
    bbox: '24.65,58.25,25.35,58.6,EPSG:4326',
    center: [58.42, 25.0],
    zoom: 11,
    habitatLimit: 50,
  },
  alam_pedja: {
    id: 'alam_pedja',
    label: 'Alam-Pedja',
    hint: 'River floodplain',
    bbox: '25.95,58.35,26.55,58.7,EPSG:4326',
    center: [58.52, 26.25],
    zoom: 11,
    habitatLimit: 50,
  },
  lahemaa: {
    id: 'lahemaa',
    label: 'Lahemaa',
    hint: 'North coast NP',
    bbox: '25.45,59.35,26.35,59.72,EPSG:4326',
    center: [59.55, 25.9],
    zoom: 10,
    habitatLimit: 60,
  },
  tartu: {
    id: 'tartu',
    label: 'Tartu county',
    hint: 'East-central',
    bbox: '26.0,58.0,27.35,58.75,EPSG:4326',
    center: [58.38, 26.7],
    zoom: 9,
    habitatLimit: 70,
  },
  parnu: {
    id: 'parnu',
    label: 'Pärnu county',
    hint: 'SW coast',
    bbox: '23.9,58.05,25.25,58.75,EPSG:4326',
    center: [58.4, 24.55],
    zoom: 9,
    habitatLimit: 70,
  },
  saaremaa: {
    id: 'saaremaa',
    label: 'Saaremaa',
    hint: 'West islands',
    bbox: '21.7,57.85,23.35,58.65,EPSG:4326',
    center: [58.3, 22.5],
    zoom: 9,
    habitatLimit: 60,
  },
  south: {
    id: 'south',
    label: 'Southern Estonia',
    hint: 'Wider south',
    bbox: '25.5,57.4,27.8,58.4,EPSG:4326',
    center: [57.85, 26.6],
    zoom: 9,
    habitatLimit: 80,
  },
  estonia: {
    id: 'estonia',
    label: 'All Estonia',
    hint: 'National view — may take a minute',
    bbox: '21.5,57.5,28.3,59.8,EPSG:4326',
    center: [58.6, 25.0],
    zoom: 7,
    habitatLimit: 40,
  },
};

export type DateWindowId = '7d' | '30d' | '90d' | 'all';

export interface DateWindowPreset {
  id: DateWindowId;
  label: string;
  /** Days back from now; null = no filter */
  days: number | null;
}

export const DATE_WINDOWS: DateWindowPreset[] = [
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
  { id: 'all', label: 'Any date', days: null },
];

export interface AuditQuery {
  regionId: RegionId;
  dateWindowId: DateWindowId;
}

export const DEFAULT_AUDIT_QUERY: AuditQuery = {
  regionId: 'estonia',
  dateWindowId: '30d',
};
