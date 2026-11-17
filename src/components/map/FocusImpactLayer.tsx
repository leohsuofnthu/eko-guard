import { bbox as turfBbox } from '@turf/turf';
import type { FeatureCollection, Geometry } from 'geojson';
import L, { type PathOptions } from 'leaflet';
import { useMemo } from 'react';
import { Circle, CircleMarker, GeoJSON, Pane, Rectangle, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import type { OverlayKey } from '../../config/basemaps';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { distanceToBoxKm } from '../../services/accumulatedImpact';
import { BUILDINGS_HALF_KM, type ContextFeature } from '../../services/contextLayers';
import { resultImageUrl } from '../../services/treeCover';
import { ClippedImageOverlay } from './ClippedImageOverlay';

const MAX_DOTS_PER_SOURCE = 120;
const DOT_STYLE: Record<string, PathOptions> = Object.fromEntries(
  PRESSURE_SOURCES.map((s) => [s.id, { color: '#fff', weight: 1, fillColor: s.color, fillOpacity: 0.85 }]),
);
/** Stacking order of the satellite layers: trees at the bottom, notice outlines on top. */
const SATELLITE_LAYERS: Extract<OverlayKey, 'trees' | 'open_notice' | 'open_free' | 'outlines'>[] = ['trees', 'open_notice', 'open_free', 'outlines'];

const toCollection = (features: ContextFeature[]): FeatureCollection<Geometry> => ({ type: 'FeatureCollection', features });

const nestingStyle = (f?: ContextFeature): PathOptions => {
  const red = f?.properties?.varv === 'punane';
  const color = red ? '#e11d48' : '#facc15';
  return { color, weight: 1.5, dashArray: '4 3', fillColor: color, fillOpacity: 0.14 };
};
const oldStandStyle = (): PathOptions => ({ color: '#b45309', weight: 1, fillColor: '#f59e0b', fillOpacity: 0.28 });
const seaShoreStyle = (): PathOptions => ({ color: '#0284c7', weight: 1.2, dashArray: '2 3', fillColor: '#0ea5e9', fillOpacity: 0.12 });
const roadStyle = (f?: ContextFeature): PathOptions =>
  f?.properties?.tyyp_tekst === 'Rada'
    ? { color: '#e2e8f0', weight: 1.5, opacity: 0.9, dashArray: '3 4' }
    : { color: '#e2e8f0', weight: 2.5, opacity: 0.95 };
const waterStyle = (f?: ContextFeature): PathOptions =>
  f?.properties?.zone === 'water'
    ? { color: '#0ea5e9', weight: 1, fillColor: '#0ea5e9', fillOpacity: 0.3 }
    : { color: '#38bdf8', weight: 1, fillColor: '#38bdf8', fillOpacity: 0.15 };
/** Bright lime so it reads over dark forest imagery; corridors a little stronger than core areas. */
const greenNetworkStyle = (f?: ContextFeature): PathOptions =>
  /koridor/i.test(String(f?.properties?.kihi_nimi ?? ''))
    ? { color: '#bef264', weight: 2.5, opacity: 0.95, dashArray: '8 5', fillColor: '#d9f99d', fillOpacity: 0.3 }
    : { color: '#a3e635', weight: 2.5, opacity: 0.95, dashArray: '8 5', fillColor: '#d9f99d', fillOpacity: 0.2 };
const TRAIL = '#c026d3';
const trailStyle = (f?: ContextFeature): PathOptions =>
  f?.geometry.type === 'Polygon' || f?.geometry.type === 'MultiPolygon'
    ? { color: TRAIL, weight: 1, dashArray: '3 3', fillColor: '#e879f9', fillOpacity: 0.14 }
    : { color: TRAIL, weight: 2.5, opacity: 0.95 };
const trailPoint = (_f: unknown, latlng: L.LatLng) =>
  L.circleMarker(latlng, { pane: 'context-layers', radius: 5, color: '#ffffff', weight: 1.5, fillColor: TRAIL, fillOpacity: 1 });
const homeStyle = (): PathOptions => ({ color: '#92400e', weight: 1, fillColor: '#fbbf24', fillOpacity: 0.85 });
/** The square the rank counts buildings in: BUILDINGS_HALF_KM on each side of the permit's centre. */
const countSquare = (lon: number, lat: number): L.LatLngBoundsExpression => {
  const dLat = BUILDINGS_HALF_KM / 111;
  const dLon = BUILDINGS_HALF_KM / (111 * Math.cos((lat * Math.PI) / 180));
  return [[lat - dLat, lon - dLon], [lat + dLat, lon + dLon]];
};
const trailTooltip = (f: ContextFeature, layer: L.Layer) => {
  const name = f.properties?.nimi ? `${f.properties.kind}: ${f.properties.nimi}` : String(f.properties?.kind ?? '');
  if (name) layer.bindTooltip(name, { sticky: true });
};

interface Props {
  analysis: FocusAnalysis;
  settings: ImpactSettings;
}

/** Radius ring, satellite layers and nearby-activity dots for the selected permit. The details live in the side panel. */
export function FocusImpactLayer({ analysis, settings }: Props) {
  const { lon, lat, assessment, tree, layers } = analysis;
  const meta = tree.state.status === 'ready' ? tree.state.meta : null;
  const focusId = analysis.focus?.properties.id ?? '';
  const contextData = analysis.context.status === 'ready' ? analysis.context.data : null;

  // Context layers are fetched for a box; show only what reaches into the radius circle.
  const context = useMemo(() => {
    if (!contextData) return null;
    const within = (fs: ContextFeature[]) =>
      fs.filter((f) => distanceToBoxKm(lon, lat, turfBbox(f) as [number, number, number, number]) <= settings.radiusKm);
    return {
      nesting: toCollection(within(contextData.nesting)),
      roads: toCollection(within(contextData.roads)),
      water: toCollection(within(contextData.water)),
      oldstands: toCollection(within(contextData.oldStands)),
      seashore: toCollection(within(contextData.seashore)),
      greennetwork: toCollection(within(contextData.greenNetwork ?? [])),
      trails: toCollection(within(contextData.recreation ?? [])),
      homes: toCollection(contextData.homes ?? []),
      buildingCount: contextData.buildings ?? null,
    };
  }, [contextData, lon, lat, settings.radiusKm]);

  // Heaviest items per source, so hundreds of notices cannot hide mining, peat or species.
  const dots = useMemo(() => {
    const perSource = new Map<string, number>();
    return (assessment?.impact.inRange ?? []).filter((r) => {
      const n = perSource.get(r.item.source) ?? 0;
      perSource.set(r.item.source, n + 1);
      return n < MAX_DOTS_PER_SOURCE;
    });
  }, [assessment]);

  // Built once per permit: fresh pathOptions on every render made react-leaflet restyle every dot on each click.
  const dotMarkers = useMemo(
    () =>
      dots.map((r, i) => (
        <CircleMarker
          key={i}
          center={[r.item.lat, r.item.lon]}
          radius={r.item.source === 'permit' || r.item.source === 'clearcut' ? 3.5 : 5.5}
          pathOptions={DOT_STYLE[r.item.source] ?? DOT_STYLE.permit}
        >
          <Tooltip>{`${r.item.label} · ${r.km.toFixed(1)} km`}</Tooltip>
        </CircleMarker>
      )),
    [dots],
  );

  return (
    <>
      {meta
        ? meta.layers
          ? SATELLITE_LAYERS.map((key, i) =>
              layers[key] && meta.layers?.[key] ? (
                <ClippedImageOverlay
                  key={key}
                  url={resultImageUrl(meta, meta.layers[key]!)}
                  bounds={meta.bounds}
                  zIndex={10 + i}
                  className="layer-fade"
                  lat={lat}
                  lon={lon}
                  radiusKm={settings.radiusKm}
                />
              ) : null,
            )
          : layers.trees
            ? // older result: one combined image, shown with the "Still forest" toggle
              [
                <ClippedImageOverlay
                  key="legacy"
                  url={resultImageUrl(meta, 'overlay.png')}
                  bounds={meta.bounds}
                  zIndex={10}
                  opacity={0.9}
                  lat={lat}
                  lon={lon}
                  radiusKm={settings.radiusKm}
                />,
              ]
            : null
        : null}
      {context ? (
        // Above the satellite images, below the dots. Only trails take the pointer, to show their names.
        <Pane name="context-layers" style={{ zIndex: 450 }}>
          {layers.greennetwork && context.greennetwork.features.length ? (
            <GeoJSON key={`greennetwork|${focusId}|${settings.radiusKm}`} data={context.greennetwork} style={greenNetworkStyle} interactive={false} />
          ) : null}
          {layers.water && context.water.features.length ? (
            <GeoJSON key={`water|${focusId}|${settings.radiusKm}`} data={context.water} style={waterStyle} interactive={false} />
          ) : null}
          {layers.seashore && context.seashore.features.length ? (
            <GeoJSON key={`seashore|${focusId}|${settings.radiusKm}`} data={context.seashore} style={seaShoreStyle} interactive={false} />
          ) : null}
          {layers.oldstands && context.oldstands.features.length ? (
            <GeoJSON key={`oldstands|${focusId}|${settings.radiusKm}`} data={context.oldstands} style={oldStandStyle} interactive={false} />
          ) : null}
          {layers.nesting && context.nesting.features.length ? (
            <GeoJSON key={`nesting|${focusId}|${settings.radiusKm}`} data={context.nesting} style={nestingStyle} interactive={false} />
          ) : null}
          {layers.roads && context.roads.features.length ? (
            <GeoJSON key={`roads|${focusId}|${settings.radiusKm}`} data={context.roads} style={roadStyle} interactive={false} />
          ) : null}
          {layers.homes ? (
            <>
              <Rectangle
                key={`homes-square|${focusId}`}
                bounds={countSquare(lon, lat)}
                pathOptions={{ color: '#f59e0b', weight: 1.5, dashArray: '5 4', fill: false }}
              >
                <Tooltip sticky>
                  {context.buildingCount == null
                    ? 'Buildings could not be counted'
                    : `${context.buildingCount} buildings in this 1 km square (10 or more add points to the rank)`}
                </Tooltip>
              </Rectangle>
              {context.homes.features.length ? (
                <GeoJSON key={`homes|${focusId}`} data={context.homes} style={homeStyle} interactive={false} />
              ) : null}
            </>
          ) : null}
          {layers.trails && context.trails.features.length ? (
            <GeoJSON
              key={`trails|${focusId}|${settings.radiusKm}`}
              data={context.trails}
              style={trailStyle as never}
              pointToLayer={trailPoint}
              onEachFeature={trailTooltip as never}
            />
          ) : null}
        </Pane>
      ) : null}
      <Circle
        center={[lat, lon]}
        radius={settings.radiusKm * 1000}
        pathOptions={{ color: '#ffffff', weight: 2, dashArray: '7 6', fillOpacity: 0 }}
        interactive={false}
      />
      {layers.dots ? dotMarkers : null}
    </>
  );
}
