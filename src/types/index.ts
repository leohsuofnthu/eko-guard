import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';

export type PermitStatus = 'conflict' | 'safe';
export type AlertSeverity = 'critical' | 'info';
export type ApiSourceStatus = 'idle' | 'loading' | 'live' | 'fallback' | 'error';
/** NGO spatial rule sets / map habitat layers */
export type HabitatLayerId =
  | 'birds'
  | 'peatlands'
  | 'vep'
  | 'natura'
  | 'protected'
  | 'hoiuala'
  | 'compensation';

export type PolygonGeometry = Polygon | MultiPolygon;

export interface ProtectedZoneProperties {
  name: string;
  category: string;
  source: string;
  code?: string;
  layerId: HabitatLayerId;
}

export type OwnershipType = 'state' | 'private' | 'company' | 'unknown';

export interface PermitProperties {
  id: string;
  status: PermitStatus;
  type: string;
  area: string;
  applicant: string;
  overlapPercent?: number;
  cadastralNr?: string;
  conflictZoneName?: string;
  /** Which NGO habitat layers this permit intersects */
  conflictLayers?: HabitatLayerId[];
  /** Official decision code from Keskkonnaamet (e.g. JAH) */
  decision?: string;
  /** Full otsuse_pohjendus text from Metsaregister */
  reason?: string;
  volumeM3?: number;
  approvedAt?: string;
  /** Epoch ms for date-window filtering (from otsus_kinnitatud_kp) */
  approvedAtMs?: number;
  validUntil?: string;
  /** Epoch ms for kehtiv_kuni when parseable */
  validUntilMs?: number;
  compartmentNr?: string;
  /** Inferred from applicant / metskond fields */
  ownership?: OwnershipType;
  workCode?: string;
}

export type ProtectedZoneFeature = Feature<PolygonGeometry, ProtectedZoneProperties>;
export type PermitFeature = Feature<PolygonGeometry, PermitProperties>;

export type ProtectedZoneCollection = FeatureCollection<
  PolygonGeometry,
  ProtectedZoneProperties
>;
export type PermitCollection = FeatureCollection<PolygonGeometry, PermitProperties>;

export interface Alert {
  id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  time: string;
  overlapPercent?: number;
  conflictZoneName?: string;
  conflictLayers?: HabitatLayerId[];
  type?: string;
  area?: string;
  decision?: string;
  reason?: string;
  volumeM3?: number;
  approvedAt?: string;
  cadastralNr?: string;
  ownership?: OwnershipType;
  harmScore?: number;
  harmLevel?: 'critical' | 'high' | 'medium' | 'low';
  patternScore?: number;
  patternLevel?: 'critical' | 'high' | 'medium' | 'low';
  daysLeftToDispute?: number | null;
  nearbyPermitCount?: number;
}

export interface ApiSourceStates {
  metsaregister: ApiSourceStatus;
  eelis: ApiSourceStatus;
}

/** How much of the chosen window is on the map: the newest `shown` of `total` notices (total is null when unknown). */
export interface PermitCoverage {
  shown: number;
  total: number | null;
}

export interface SpatialAuditResult {
  protectedZones: ProtectedZoneCollection;
  permits: PermitCollection;
  alerts: Alert[];
  sources: ApiSourceStates;
  /** Absent in results cached before this field existed. */
  permitCoverage?: PermitCoverage;
}
