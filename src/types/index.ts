import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';

export type PermitStatus = 'conflict' | 'safe';
export type AlertSeverity = 'critical' | 'info';
export type ApiSourceStatus = 'loading' | 'live' | 'fallback' | 'error';

export type PolygonGeometry = Polygon | MultiPolygon;

export interface ProtectedZoneProperties {
  name: string;
  category: string;
  source: string;
  code?: string;
}

export interface PermitProperties {
  id: string;
  status: PermitStatus;
  type: string;
  area: string;
  applicant: string;
  overlapPercent?: number;
  cadastralNr?: string;
  conflictZoneName?: string;
  /** Official decision code from Keskkonnaamet (e.g. JAH) */
  decision?: string;
  /** Full otsuse_pohjendus text from Metsaregister */
  reason?: string;
  volumeM3?: number;
  approvedAt?: string;
  validUntil?: string;
  compartmentNr?: string;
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
  type?: string;
  area?: string;
  decision?: string;
  reason?: string;
  volumeM3?: number;
  approvedAt?: string;
  cadastralNr?: string;
}

export interface ApiSourceStates {
  metsaregister: ApiSourceStatus;
  eelis: ApiSourceStatus;
}

export interface SpatialAuditResult {
  protectedZones: ProtectedZoneCollection;
  permits: PermitCollection;
  alerts: Alert[];
  sources: ApiSourceStates;
}
