/** Named map extents for WFS bbox queries (minLon,minLat,maxLon,maxLat,EPSG:4326). */

export type RegionId = 'karula' | 'voru' | 'south' | 'estonia';

export interface RegionPreset {
  id: RegionId;
  label: string;
  hint: string;
  /** WFS bbox fragment including CRS */
  bbox: string;
  center: [number, number];
  zoom: number;
  permitLimit: number;
  habitatLimit: number;
}

export const REGION_PRESETS: Record<RegionId, RegionPreset> = {
  karula: {
    id: 'karula',
    label: 'Karula',
    hint: 'Demo hotspot',
    bbox: '26.2,57.55,26.85,57.9,EPSG:4326',
    center: [57.7126, 26.505],
    zoom: 12,
    permitLimit: 80,
    habitatLimit: 40,
  },
  voru: {
    id: 'voru',
    label: 'Võru county',
    hint: 'South-east EE',
    bbox: '26.4,57.4,27.6,58.0,EPSG:4326',
    center: [57.72, 27.0],
    zoom: 10,
    permitLimit: 120,
    habitatLimit: 60,
  },
  south: {
    id: 'south',
    label: 'Southern Estonia',
    hint: 'Wider south',
    bbox: '25.5,57.4,27.8,58.4,EPSG:4326',
    center: [57.85, 26.6],
    zoom: 9,
    permitLimit: 150,
    habitatLimit: 80,
  },
  estonia: {
    id: 'estonia',
    label: 'All Estonia',
    hint: 'Heavier load',
    bbox: '21.5,57.5,28.3,59.8,EPSG:4326',
    center: [58.6, 25.0],
    zoom: 7,
    permitLimit: 200,
    habitatLimit: 100,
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
  regionId: 'karula',
  dateWindowId: '30d',
};
