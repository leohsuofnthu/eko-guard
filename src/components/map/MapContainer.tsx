import { ArrowLeft, Loader2 } from 'lucide-react';
import { MapContainer as LeafletMap, TileLayer, ZoomControl } from 'react-leaflet';

import type { HeatCluster } from '../../services/heatClusters';
import type { PermitCollection, ProtectedZoneCollection } from '../../types';
import {
  REGION_PRESETS,
  regionMaxBounds,
  regionMinZoom,
  type RegionId,
} from '../../config/regions';
import { ClusterPermitPanel } from './ClusterPermitPanel';
import { FocusPermitController } from './FocusPermitController';
import { HeatOverviewLayer } from './HeatOverviewLayer';
import { MapLegend } from './MapLegend';
import { PermitsLayer } from './PermitsLayer';
import { ProtectedZoneLayer } from './ProtectedZoneLayer';

export type MapMode = 'overview' | 'detail';

const EMPTY_PERMITS: PermitCollection = { type: 'FeatureCollection', features: [] };
const EMPTY_ZONES: ProtectedZoneCollection = {
  type: 'FeatureCollection',
  features: [],
};

interface MapViewProps {
  mode: MapMode;
  onModeChange: (mode: MapMode) => void;
  protectedZones?: ProtectedZoneCollection | null;
  permits?: PermitCollection | null;
  clusters: HeatCluster[];
  riskById: Map<string, { score: number; level: string }>;
  activeCluster: HeatCluster | null;
  onSelectCluster: (cluster: HeatCluster | null) => void;
  onSelectPermitFromCluster: (permitId: string) => void;
  focusPermitId: string | null;
  focusToken: number;
  mapCenter: [number, number];
  mapZoom: number;
  regionKey: string;
  regionLabel: string;
  loading?: boolean;
  enriching?: boolean;
  progress?: { percent: number; label: string } | null;
}

export function MapView({
  mode,
  onModeChange,
  protectedZones,
  permits,
  clusters,
  riskById,
  activeCluster,
  onSelectCluster,
  onSelectPermitFromCluster,
  focusPermitId,
  focusToken,
  mapCenter,
  mapZoom,
  regionKey,
  regionLabel,
  loading = false,
  enriching: _enriching = false,
  progress = null,
}: MapViewProps) {
  const isOverview = mode === 'overview';
  const estonia = REGION_PRESETS.estonia;
  const selectedRegion = REGION_PRESETS[regionKey as RegionId] ?? estonia;
  /** Overview = national heat; detail = selected monitor area */
  const frameRegion = isOverview ? estonia : selectedRegion;
  const maxBounds = regionMaxBounds(frameRegion);
  const minZoom = regionMinZoom(frameRegion);
  const zoneData = protectedZones ?? EMPTY_ZONES;
  const permitData = permits ?? EMPTY_PERMITS;
  const hasHeat = clusters.length > 0;

  const clusterPermits = activeCluster
    ? permitData.features.filter((f) =>
        activeCluster.permitIds.includes(f.properties.id),
      )
    : [];

  const focusedPermit = focusPermitId
    ? permitData.features.find((f) => f.properties.id === focusPermitId)?.properties
    : null;

  return (
    <div className="relative min-h-0 flex-1 bg-gray-100">
      <LeafletMap
        key={`${regionKey}-${mode}`}
        center={isOverview ? estonia.center : mapCenter}
        zoom={isOverview ? estonia.zoom : mapZoom}
        minZoom={minZoom}
        maxBounds={maxBounds}
        maxBoundsViscosity={1}
        zoomControl={false}
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <ZoomControl position="topleft" />
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution='Tiles &copy; Esri | &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> | EKO-Guard'
          maxZoom={19}
        />
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          pane="overlayPane"
          opacity={0.9}
          maxZoom={19}
        />

        {isOverview ? (
          <HeatOverviewLayer
            clusters={clusters}
            activeClusterId={activeCluster?.id ?? null}
            onSelectCluster={(c) => onSelectCluster(c)}
          />
        ) : (
          <>
            <ProtectedZoneLayer data={zoneData} dimmed={Boolean(focusPermitId)} />
            <PermitsLayer
              data={permitData}
              focusPermitId={focusPermitId}
              focusToken={focusToken}
            />
            <FocusPermitController
              permitId={focusPermitId}
              focusToken={focusToken}
              permits={permitData}
            />
          </>
        )}
      </LeafletMap>

      {(loading || progress) && (
        <div className="absolute inset-0 z-[480] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <Loader2 className="h-6 w-6 shrink-0 animate-spin text-brand-600" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900">
                  {loading ? 'Loading spatial data' : 'Enriching map'}
                </p>
                <p className="mt-0.5 truncate text-xs text-gray-600">
                  {progress?.label ??
                    (loading ? 'Fetching permits…' : 'Loading habitats & conflicts…')}
                </p>
              </div>
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(progress?.percent ?? (loading ? 12 : 55), 4)}%` }}
              />
            </div>
            <p className="mt-2 text-right text-[11px] font-medium tabular-nums text-gray-500">
              {Math.round(progress?.percent ?? (loading ? 12 : 55))}%
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
              {regionLabel.includes('Estonia')
                ? 'National load can take up to a minute — hang tight.'
                : 'Fetching live WFS permits and habitats…'}
            </p>
          </div>
        </div>
      )}

      <div className="absolute left-14 top-4 z-[450] flex flex-wrap items-center gap-2">
        {isOverview ? (
          <div className="rounded-lg border border-gray-200 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur-sm">
            <p className="font-bold text-gray-800">Pressure overview</p>
            <p className="text-gray-600">
              {hasHeat
                ? `Heat for ${regionLabel} — click a hot zone for permit list`
                : `No permits in view for ${regionLabel}`}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onSelectCluster(null);
              onModeChange('overview');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/95 px-3 py-2 text-xs font-semibold text-gray-800 shadow-md backdrop-blur-sm hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Pressure overview
          </button>
        )}
        {isOverview && hasHeat && (
          <button
            type="button"
            onClick={() => onModeChange('detail')}
            className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 shadow-md hover:bg-brand-100"
          >
            Show full polygons
          </button>
        )}
        {!isOverview && focusedPermit && (
          <div className="rounded-lg border-2 border-yellow-400 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur-sm">
            <p className="font-bold text-gray-900">Selected permit</p>
            <p className="text-gray-700">
              {focusedPermit.id}
              <span className="text-gray-500"> · {focusedPermit.type}</span>
            </p>
            <p className="mt-0.5 text-amber-700">
              Thick yellow outline = this permit (habitats faded)
            </p>
          </div>
        )}
      </div>

      {isOverview && activeCluster && (
        <ClusterPermitPanel
          cluster={activeCluster}
          permits={clusterPermits}
          riskById={riskById}
          onClose={() => onSelectCluster(null)}
          onSelectPermit={onSelectPermitFromCluster}
        />
      )}

      <MapLegend mode={mode} />
    </div>
  );
}
