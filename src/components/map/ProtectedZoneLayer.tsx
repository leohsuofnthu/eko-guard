import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GeoJSON } from 'react-leaflet';
import type L from 'leaflet';
import type { Layer, Path, PathOptions } from 'leaflet';

import { HABITAT_LAYER_BY_ID } from '../../config/habitatLayers';
import type { HabitatLayerId, ProtectedZoneCollection } from '../../types';

const fallbackStyle: PathOptions = {
  color: '#059669',
  fillColor: '#34d399',
  weight: 1.5,
  fillOpacity: 0.42,
  opacity: 0.85,
};

function styleForLayer(
  layerId: HabitatLayerId | undefined,
  dimmed: boolean,
): PathOptions {
  const base = (layerId && HABITAT_LAYER_BY_ID[layerId]?.style) || fallbackStyle;
  if (!dimmed) return base;
  return {
    ...base,
    weight: 1,
    fillOpacity: Math.min(Number(base.fillOpacity ?? 0.4) * 0.35, 0.18),
    opacity: 0.4,
  };
}

interface ProtectedZoneLayerProps {
  /** Every loaded zone; the shapes are made once per load. */
  data: ProtectedZoneCollection;
  /** Zone types switched on; the others are taken off the map without rebuilding anything. */
  activeLayers: readonly HabitatLayerId[];
  /** Fade habitats so a focused permit reads clearly */
  dimmed?: boolean;
}

let loadCounter = 0;

/** Protected-area outlines. Toggling a type or selecting a permit adds, removes or restyles shapes in place. */
export function ProtectedZoneLayer({ data, activeLayers, dimmed = false }: ProtectedZoneLayerProps) {
  const groupRef = useRef<L.GeoJSON | null>(null);
  const layers = useRef<{ layer: Path; layerId: HabitatLayerId }[]>([]);
  const dimRef = useRef(dimmed);
  dimRef.current = dimmed;

  const dataKey = useMemo(() => {
    loadCounter += 1;
    return `habitats-${loadCounter}`;
  }, [data]);

  useEffect(() => {
    layers.current = [];
  }, [dataKey]);

  // Stable for one load: react-leaflet restyles every feature whenever `style` is a new function.
  const style = useCallback(
    (feature?: { properties?: { layerId?: string } }) =>
      styleForLayer(feature?.properties?.layerId as HabitatLayerId | undefined, dimRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataKey],
  );

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const on = new Set(activeLayers);
    for (const { layer, layerId } of layers.current) {
      if (!on.has(layerId)) {
        if (group.hasLayer(layer)) group.removeLayer(layer);
        continue;
      }
      if (!group.hasLayer(layer)) group.addLayer(layer);
      layer.setStyle(styleForLayer(layerId, dimmed));
    }
  }, [activeLayers, dimmed, dataKey]);

  return (
    <GeoJSON
      key={dataKey}
      ref={groupRef}
      data={data}
      style={style as never}
      onEachFeature={(feature, layer: Layer) => {
        layers.current.push({ layer: layer as Path, layerId: feature.properties.layerId as HabitatLayerId });
        layer.bindTooltip(
          `<div class="font-sans text-body">
            <strong class="text-emerald-700">${feature.properties.name}</strong><br>
            <span class="text-small text-gray-500">${feature.properties.category}</span><br>
            <span class="text-small text-gray-500">${feature.properties.source}</span>
          </div>`,
          { sticky: true, className: 'rounded border-0 bg-white p-2 shadow-lg' },
        );
      }}
    />
  );
}
