import { bbox as turfBbox } from '@turf/turf';
import type { FeatureCollection, Geometry } from 'geojson';
import L, { type PathOptions } from 'leaflet';
import { useMemo } from 'react';
import { Circle, CircleMarker, GeoJSON, Marker, Pane, Rectangle, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { distanceToBoxKm } from '../../services/accumulatedImpact';
import { BUILDINGS_HALF_KM, type ContextFeature } from '../../services/contextLayers';

const MAX_DOTS_PER_SOURCE = 120;
/** A pulsing ring on the selected permit, so it can be found at any zoom among thousands of outlines. */
const FOCUS_PIN = L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: '<div class="focus-pulse"></div>' });
const DOT_STYLE: Record<string, PathOptions> = Object.fromEntries(
  PRESSURE_SOURCES.map((s) => [s.id, { color: '#fff', weight: 1, fillColor: s.color, fillOpacity: 0.85 }]),
);

const toCollection = (features: ContextFeature[]): FeatureCollection<Geometry> => ({ type: 'FeatureCollection', features });

const nestingStyle = (f?: ContextFeature): PathOptions => {
  const red = f?.properties?.varv === 'punane';
  const color = red ? '#e11d48' : '#facc15';
  // Light: many stands lie within 2 km, so heavy outlines would hide the map. The fill carries the colour.
  return { color, weight: 0.75, opacity: 0.6, fillColor: color, fillOpacity: 0.22 };
};
const oldStandStyle = (): PathOptions => ({ color: '#b45309', weight: 1, fillColor: '#f59e0b', fillOpacity: 0.28 });
const seaShoreStyle = (): PathOptions => ({ color: '#0284c7', weight: 1.2, dashArray: '2 3', fillColor: '#0ea5e9', fillOpacity: 0.12 });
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

/** Radius ring, context layers and nearby-activity dots for the selected permit. The details live in the side panel. */
export function FocusImpactLayer({ analysis, settings }: Props) {
  const { lon, lat, assessment, spotlight } = analysis;
  // A tapped "Around this permit" line shows only that evidence; otherwise the layer toggles decide.
  const layers = useMemo(
    () =>
      spotlight
        ? (Object.fromEntries(Object.keys(analysis.layers).map((k) => [k, k === spotlight.layer])) as typeof analysis.layers)
        : analysis.layers,
    [spotlight, analysis.layers],
  );
  const focusId = analysis.focus?.properties.id ?? '';
  const contextData = analysis.context.status === 'ready' ? analysis.context.data : null;

  // Context layers are fetched for a box; show only what reaches into the radius circle.
  const context = useMemo(() => {
    if (!contextData) return null;
    const within = (fs: ContextFeature[]) =>
      fs.filter((f) => distanceToBoxKm(lon, lat, turfBbox(f) as [number, number, number, number]) <= settings.radiusKm);
    return {
      nesting: toCollection(within(contextData.nesting)),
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
    const only = spotlight?.sources ? new Set<string>(spotlight.sources) : null;
    return (assessment?.impact.inRange ?? []).filter((r) => {
      if (only && !only.has(r.item.source)) return false;
      const n = perSource.get(r.item.source) ?? 0;
      perSource.set(r.item.source, n + 1);
      return n < MAX_DOTS_PER_SOURCE;
    });
  }, [assessment, spotlight]);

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
      {context ? (
        // Above the imagery, below the dots. Only trails take the pointer, to show their names.
        <Pane name="context-layers" style={{ zIndex: 450 }}>
          {layers.greennetwork && context.greennetwork.features.length ? (
            <GeoJSON key={`greennetwork|${focusId}|${settings.radiusKm}`} data={context.greennetwork} style={greenNetworkStyle} interactive={false} />
          ) : null}
          {layers.water && context.seashore.features.length ? (
            <GeoJSON key={`seashore|${focusId}|${settings.radiusKm}`} data={context.seashore} style={seaShoreStyle} interactive={false} />
          ) : null}
          {layers.water && context.water.features.length ? (
            <GeoJSON key={`water|${focusId}|${settings.radiusKm}`} data={context.water} style={waterStyle} interactive={false} />
          ) : null}
          {layers.oldstands && context.oldstands.features.length ? (
            <GeoJSON key={`oldstands|${focusId}|${settings.radiusKm}`} data={context.oldstands} style={oldStandStyle} interactive={false} />
          ) : null}
          {layers.nesting && context.nesting.features.length ? (
            <GeoJSON key={`nesting|${focusId}|${settings.radiusKm}`} data={context.nesting} style={nestingStyle} interactive={false} />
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
      {analysis.overlapZones?.length ? (
        // The protected areas the permit overlaps, drawn bold so "is it in a protected area?" can be seen, not only read.
        <GeoJSON
          key={`overlap|${focusId}|${analysis.overlapZones.length}`}
          data={{ type: 'FeatureCollection', features: analysis.overlapZones } as never}
          style={() => ({ color: '#059669', weight: 3, opacity: 1, fillColor: '#10b981', fillOpacity: 0.12 })}
          onEachFeature={(f, layer) => layer.bindTooltip(String((f.properties as { name?: string })?.name ?? ''), { sticky: true })}
        />
      ) : null}
      <Circle
        center={[lat, lon]}
        radius={settings.radiusKm * 1000}
        pathOptions={{ color: '#ffffff', weight: 2, dashArray: '7 6', fillOpacity: 0 }}
        interactive={false}
      />
      {layers.dots ? dotMarkers : null}
      <Marker position={[lat, lon]} icon={FOCUS_PIN} interactive={false} keyboard={false} zIndexOffset={1000} />
    </>
  );
}
