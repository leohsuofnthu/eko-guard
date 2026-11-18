import type L from 'leaflet';
import { Loader2, LocateFixed, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  MapContainer as LeafletMap,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import type { ImpactSettings } from '../../config/accumulatedImpact';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import type { HeatCluster } from '../../services/heatClusters';
import type { RankGroup } from '../../services/rankFeed';
import type { HabitatLayerId, PermitCollection, ProtectedZoneCollection } from '../../types';
import type { AreaEntry } from '../../services/areaReport';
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
import { HeatOverviewLayer, PRESSURE_STEPS } from './HeatOverviewLayer';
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

/** One map for overview and detail (so moving between them is a flight, not a reload): keep its limits in step. */
function BoundsController({ maxBounds, minZoom }: { maxBounds: L.LatLngBoundsExpression | undefined; minZoom: number | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (minZoom != null) map.setMinZoom(minZoom);
    map.setMaxBounds(maxBounds ?? (null as unknown as L.LatLngBoundsExpression));
  }, [map, maxBounds, minZoom]);
  return null;
}

/** Zoom decides what the map shows, like any map app: pins when zoomed out, every notice shape when zoomed in. A gap
 * between the two levels stops it flickering at the edge. A selected permit keeps the shapes whatever the zoom. */
const SHAPES_FROM_ZOOM = 9;
const PINS_BELOW_ZOOM = 8.5;
function ZoomModeWatcher({ mode, focused, onModeChange }: { mode: MapMode; focused: boolean; onModeChange: (m: MapMode) => void }) {
  const map = useMapEvents({
    zoomend() {
      if (focused) return;
      const z = map.getZoom();
      if (mode === 'overview' && z >= SHAPES_FROM_ZOOM) onModeChange('detail');
      else if (mode === 'detail' && z < PINS_BELOW_ZOOM) onModeChange('overview');
    },
  });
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
  /** Places to look at first, drawn as numbered pins on the national overview. */
  pins?: RankGroup[];
  riskById: Map<string, { score: number; level: string }>;
  activeCluster: HeatCluster | null;
  onSelectCluster: (cluster: HeatCluster | null) => void;
  onSelectPermitFromCluster: (permitId: string) => void;
  /** Every loaded notice (and every loaded zone), before the filters: the map shapes are built from these once. */
  basePermits?: PermitCollection | null;
  baseZones?: ProtectedZoneCollection | null;
  activeLayers: readonly HabitatLayerId[];
  focusPermitId: string | null;
  focusToken: number;
  onSelectPermit: (permitId: string) => void;
  impactSettings: ImpactSettings;
  analysis: FocusAnalysis;
  onClearFocus: () => void;
  mapCenter: [number, number];
  mapZoom: number;
  regionKey: string;
  loading?: boolean;
  enriching?: boolean;
  progress?: { percent: number; label: string } | null;
  /** Bumped when the user leaves a permit: the map flies back out to the chosen area. */
  homeToken?: number;
  /** Protected areas from the nightly area report: the pressure circles in the overview. */
  areas?: AreaEntry[];
}

export function MapView({
  mode,
  onModeChange,
  protectedZones,
  permits,
  pins,
  riskById,
  activeCluster,
  onSelectCluster,
  onSelectPermitFromCluster,
  basePermits,
  baseZones,
  activeLayers,
  focusPermitId,
  focusToken,
  onSelectPermit,
  impactSettings,
  analysis,
  onClearFocus,
  mapCenter,
  mapZoom,
  regionKey,
  loading = false,
  enriching: _enriching = false,
  progress = null,
  homeToken = 0,
  areas,
}: MapViewProps) {
  const [resetToken, setResetToken] = useState(0);
  const [basemapId, setBasemapId] = useState<BasemapId>(loadBasemap);
  const basemap = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0];
  const isOverview = mode === 'overview';
  const estonia = REGION_PRESETS.estonia;
  const selectedRegion = REGION_PRESETS[regionKey as RegionId] ?? estonia;
  /** Overview = national heat; detail = selected monitor area */
  const frameRegion = isOverview ? estonia : selectedRegion;
  const maxBounds = useMemo(() => regionMaxBounds(frameRegion), [frameRegion]);
  const minZoom = regionMinZoom(frameRegion);
  const zoneData = baseZones ?? protectedZones ?? EMPTY_ZONES;
  const permitData = permits ?? EMPTY_PERMITS;
  const basePermitData = basePermits ?? permitData;
  // Reset and Back fly to the chosen area; zoom then picks pins or shapes.
  const frameCenter = mapCenter;
  const frameZoom = mapZoom;

  const focusedFeature = focusPermitId
    ? (basePermitData.features.find((f) => f.properties.id === focusPermitId) ?? null)
    : null;

  const clusterPermits = activeCluster
    ? permitData.features.filter((f) =>
        activeCluster.permitIds.includes(f.properties.id),
      )
    : [];

  return (
    <div className="relative min-h-0 flex-1 bg-fog-100">
      <LeafletMap
        key={regionKey}
        center={isOverview ? estonia.center : mapCenter}
        zoom={isOverview ? estonia.zoom : mapZoom}
        minZoom={minZoom}
        maxBounds={maxBounds}
        maxBoundsViscosity={1}
        zoomControl={false}
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <ZoomControl position="bottomright" />
        <MapResizeWatcher />
        <BoundsController maxBounds={maxBounds} minZoom={minZoom} />
        <ZoomModeWatcher mode={mode} focused={Boolean(focusPermitId)} onModeChange={onModeChange} />
        <RegionFrameController
          center={frameCenter}
          zoom={frameZoom}
          resetToken={resetToken + homeToken}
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
          <HeatOverviewLayer areas={areas} pins={pins} onSelectPin={onSelectPermit} />
        ) : (
          <>
            <ProtectedZoneLayer data={zoneData} activeLayers={activeLayers} dimmed={Boolean(focusPermitId)} />
            <PermitsLayer
              base={basePermitData}
              shown={permitData}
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
              permits={basePermitData}
              radiusKm={impactSettings.radiusKm}
            />
          </>
        )}
      </LeafletMap>

      {(loading || progress) && (
        // A small pill, not a modal: the lists and the panel keep working while the map data arrives.
        <div role="status" className="pointer-events-none absolute left-1/2 top-2 z-[460] w-56 -translate-x-1/2 rounded-full border border-fog-200 bg-white/95 px-3 py-1.5 shadow-card backdrop-blur-sm">
          <div className="flex items-center gap-2 text-caption text-fog-700">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-600" />
            <span className="truncate">{progress?.label ?? (loading ? 'Loading notices…' : 'Loading protected areas…')}</span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-fog-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-300 ease-out"
              style={{ width: `${Math.max(progress?.percent ?? (loading ? 12 : 55), 4)}%` }}
            />
          </div>
        </div>
      )}

      {/* No mode buttons: zoom decides. Only a reset, and a quiet hint while the pins are showing. */}
      <div className="absolute left-2 top-2 z-[450] flex items-center gap-1.5">
        <button
          type="button"
          title={`Reset view to ${frameRegion.label}`}
          aria-label="Reset view"
          onClick={() => {
            onClearFocus();
            onSelectCluster(null);
            setResetToken((t) => t + 1);
          }}
          className="rounded-md border border-fog-200 bg-white/95 p-1.5 text-fog-700 shadow-sm hover:bg-white"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
        {isOverview ? (
          <span className="pointer-events-none inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-caption font-medium text-fog-600 shadow-sm">
            <ZoomIn className="h-3.5 w-3.5" /> Zoom in to see every notice
          </span>
        ) : null}
      </div>

      {isOverview && areas?.length ? (
        // What the background circles mean. Small, bottom left; the numbered pins explain themselves.
        <div className="pointer-events-none absolute bottom-6 left-2 z-[450] rounded-lg border border-fog-200 bg-white/95 px-2 py-1.5 shadow-card backdrop-blur-sm">
          <p className="max-w-[11rem] text-caption font-semibold leading-tight text-fog-800">Protected areas under felling notices since 2018</p>
          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
            {PRESSURE_STEPS.map((st) => (
              <span key={st.from} className="inline-flex items-center gap-1 text-caption text-fog-600">
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: st.color }} />
                {st.label}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {!isOverview && focusedFeature && analysis.around?.rows.some((r) => r.layer) ? (
        // What the coloured dots and shapes are, in the same words and colours as "Around this permit". Tap = spotlight.
        // Wide screens only: on a phone the same lines sit right below the map, and the legend would cover it.
        <div className="absolute bottom-6 left-2 z-[450] hidden max-w-[60%] rounded-lg border border-fog-200 bg-white/95 p-1 shadow-card backdrop-blur-sm lg:block">
          {analysis.around.rows
            .filter((r) => r.layer)
            .map((r) => {
              const on = analysis.spotlight?.key === r.key;
              const faded = analysis.spotlight != null && !on;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => analysis.setSpotlight(on ? null : r)}
                  aria-pressed={on}
                  className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-caption transition-opacity hover:bg-fog-100 ${faded ? 'opacity-40' : ''}`}
                >
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                  <span className="font-semibold tabular-nums text-fog-900">{r.value}</span>
                  <span className="truncate text-fog-600">{r.label.split(' · ')[0]}</span>
                </button>
              );
            })}
        </div>
      ) : null}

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
        nestingSeason={analysis.focus ? nestingSeasonFor(analysis.focus.properties) : null}
      />
    </div>
  );
}
