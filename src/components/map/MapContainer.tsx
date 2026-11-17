import { ArrowLeft, CircleHelp, Loader2, LocateFixed } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  MapContainer as LeafletMap,
  TileLayer,
  ZoomControl,
  useMap,
} from 'react-leaflet';

import type { ImpactSettings } from '../../config/accumulatedImpact';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import type { HeatCluster } from '../../services/heatClusters';
import type { RankGroup } from '../../services/rankFeed';
import type { PermitCollection, ProtectedZoneCollection } from '../../types';
import { nestingSeasonFor } from '../../services/accumulatedImpact';
import {
  REGION_PRESETS,
  regionMaxBounds,
  regionMinZoom,
  type RegionId,
} from '../../config/regions';
import { ClusterPermitPanel } from './ClusterPermitPanel';
import {
  BASEMAPS,
  LABELS_ATTRIBUTION,
  LABELS_URL,
  loadBasemap,
  saveBasemap,
  type BasemapId,
} from '../../config/basemaps';
import { FocusImpactLayer } from './FocusImpactLayer';
import { LayerControl } from './LayerControl';
import { FocusPermitController } from './FocusPermitController';
import { HeatOverviewLayer } from './HeatOverviewLayer';
import { PermitsLayer } from './PermitsLayer';
import { ProtectedZoneLayer } from './ProtectedZoneLayer';

export type MapMode = 'overview' | 'detail';

const EMPTY_PERMITS: PermitCollection = { type: 'FeatureCollection', features: [] };
const EMPTY_ZONES: ProtectedZoneCollection = {
  type: 'FeatureCollection',
  features: [],
};

/** Leaflet only re-measures on window resizes; panels and menus change the map's own box, so watch that too. */
function MapResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Fly back to the monitor-area frame when Reset view is clicked. */
function RegionFrameController({
  center,
  zoom,
  resetToken,
}: {
  center: [number, number];
  zoom: number;
  resetToken: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (resetToken === 0) return;
    map.closePopup();
    map.flyTo(center, zoom, { duration: 0.55 });
  }, [resetToken, center, zoom, map]);
  return null;
}

interface MapViewProps {
  mode: MapMode;
  onModeChange: (mode: MapMode) => void;
  protectedZones?: ProtectedZoneCollection | null;
  permits?: PermitCollection | null;
  clusters: HeatCluster[];
  /** Places to look at first, drawn as numbered pins on the national overview. */
  pins?: RankGroup[];
  riskById: Map<string, { score: number; level: string }>;
  activeCluster: HeatCluster | null;
  onSelectCluster: (cluster: HeatCluster | null) => void;
  onSelectPermitFromCluster: (permitId: string) => void;
  focusPermitId: string | null;
  focusToken: number;
  onSelectPermit: (permitId: string) => void;
  impactSettings: ImpactSettings;
  analysis: FocusAnalysis;
  onClearFocus: () => void;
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
  pins,
  riskById,
  activeCluster,
  onSelectCluster,
  onSelectPermitFromCluster,
  focusPermitId,
  focusToken,
  onSelectPermit,
  impactSettings,
  analysis,
  onClearFocus,
  mapCenter,
  mapZoom,
  regionKey,
  regionLabel,
  loading = false,
  enriching: _enriching = false,
  progress = null,
}: MapViewProps) {
  const [resetToken, setResetToken] = useState(0);
  const [basemapId, setBasemapId] = useState<BasemapId>(loadBasemap);
  const basemap = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0];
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
  const frameCenter = isOverview ? estonia.center : mapCenter;
  const frameZoom = isOverview ? estonia.zoom : mapZoom;

  const focusedFeature = focusPermitId
    ? (permitData.features.find((f) => f.properties.id === focusPermitId) ?? null)
    : null;

  const clusterPermits = activeCluster
    ? permitData.features.filter((f) =>
        activeCluster.permitIds.includes(f.properties.id),
      )
    : [];

  return (
    <div className="relative min-h-0 flex-1 bg-fog-100">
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
        <MapResizeWatcher />
        <RegionFrameController
          center={frameCenter}
          zoom={frameZoom}
          resetToken={resetToken}
        />
        <TileLayer
          key={basemap.id}
          url={basemap.url}
          attribution={basemap.attribution}
          maxNativeZoom={basemap.maxNativeZoom}
          maxZoom={20}
        />
        <TileLayer
          url={LABELS_URL}
          attribution={LABELS_ATTRIBUTION}
          pane="overlayPane"
          opacity={0.95}
          maxNativeZoom={18}
          maxZoom={20}
        />

        {isOverview ? (
          <HeatOverviewLayer
            clusters={clusters}
            activeClusterId={activeCluster?.id ?? null}
            onSelectCluster={(c) => onSelectCluster(c)}
            pins={pins}
            onSelectPin={onSelectPermit}
          />
        ) : (
          <>
            <ProtectedZoneLayer data={zoneData} dimmed={Boolean(focusPermitId)} />
            <PermitsLayer
              data={permitData}
              focusPermitId={focusPermitId}
              focusToken={focusToken}
              onSelect={onSelectPermit}
            />
            {focusedFeature ? (
              <FocusImpactLayer analysis={analysis} settings={impactSettings} />
            ) : null}
            <FocusPermitController
              permitId={focusPermitId}
              focusToken={focusToken}
              permits={permitData}
              radiusKm={impactSettings.radiusKm}
            />
          </>
        )}
      </LeafletMap>

      {(loading || progress) && (
        <div className="absolute inset-0 z-[480] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl border border-fog-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <Loader2 className="h-6 w-6 shrink-0 animate-spin text-brand-600" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-fog-900">
                  {loading ? 'Loading spatial data' : 'Enriching map'}
                </p>
                <p className="mt-0.5 truncate text-xs text-fog-600">
                  {progress?.label ??
                    (loading ? 'Fetching permits…' : 'Loading habitats & conflicts…')}
                </p>
              </div>
            </div>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-fog-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(progress?.percent ?? (loading ? 12 : 55), 4)}%` }}
              />
            </div>
            <p className="mt-2 text-right text-[11px] font-medium tabular-nums text-fog-500">
              {Math.round(progress?.percent ?? (loading ? 12 : 55))}%
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-fog-500">
              {regionLabel.includes('Estonia')
                ? 'National load can take up to a minute — hang tight.'
                : 'Fetching live WFS permits and habitats…'}
            </p>
          </div>
        </div>
      )}

      <div className="absolute left-12 top-2 z-[450] flex flex-wrap items-center gap-1.5">
        {isOverview ? (
          <div className="rounded-md border border-fog-200 bg-white/95 px-2 py-1 text-[11px] shadow-sm backdrop-blur-sm">
            <span className="font-semibold text-fog-800">Overview</span>
            <span className="text-fog-500">
              {hasHeat ? ' · click a hot zone' : ' · no permits'}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onSelectCluster(null);
              onModeChange('overview');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-fog-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-fog-800 shadow-sm hover:bg-white"
          >
            <ArrowLeft className="h-3 w-3" />
            Overview
          </button>
        )}
        {isOverview && hasHeat && (
          <button
            type="button"
            onClick={() => onModeChange('detail')}
            className="rounded-md border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-800 shadow-sm hover:bg-brand-100"
          >
            Polygons
          </button>
        )}
        <button
          type="button"
          title={`Reset view to ${frameRegion.label}`}
          onClick={() => {
            onClearFocus();
            onSelectCluster(null);
            setResetToken((t) => t + 1);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-fog-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-fog-800 shadow-sm hover:bg-white"
        >
          <LocateFixed className="h-3 w-3" />
          Reset view
        </button>
        <a
          href="/help/"
          title="How Cumulus works: using the map, what the rank means, the satellite check, asking Claude"
          className="inline-flex items-center gap-1 rounded-md border border-brand-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-brand-800 shadow-sm hover:bg-brand-50"
        >
          <CircleHelp className="h-3 w-3" aria-hidden="true" />
          How it works
        </a>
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

      <LayerControl
        basemap={basemapId}
        onBasemapChange={(id) => {
          setBasemapId(id);
          saveBasemap(id);
        }}
        overlays={focusedFeature && !isOverview ? analysis.layers : null}
        onOverlayChange={analysis.setLayer}
        satelliteReady={analysis.tree.state.status === 'ready'}
        nestingSeason={analysis.focus ? nestingSeasonFor(analysis.focus.properties) : null}
      />
    </div>
  );
}
