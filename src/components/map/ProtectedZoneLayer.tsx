import { useCallback, useMemo } from 'react';
import { GeoJSON } from 'react-leaflet';
import type { Layer, PathOptions } from 'leaflet';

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
  data: ProtectedZoneCollection;
  /** Fade habitats so a focused permit reads clearly */
  dimmed?: boolean;
}

export function ProtectedZoneLayer({
  data,
  dimmed = false,
}: ProtectedZoneLayerProps) {
  const dataKey = useMemo(
    () =>
      data.features.length === 0
        ? 'habitats-empty'
        : data.features.map((f) => `${String(f.id ?? f.properties.name)}:${f.properties.layerId}`).join('|'),
    [data],
  );
  // Stable between renders: react-leaflet restyles every feature whenever `style` is a new function.
  const style = useCallback(
    (feature?: { properties?: { layerId?: string } }) => styleForLayer(feature?.properties?.layerId as HabitatLayerId | undefined, dimmed),
    [dimmed],
  );

  return (
    <GeoJSON
      key={`${dataKey}|dim:${dimmed ? 1 : 0}`}
      data={data}
      style={style as never}
      onEachFeature={(feature, layer: Layer) => {
        layer.bindTooltip(
          `<div class="font-sans text-sm">
            <strong class="text-emerald-700">${feature.properties.name}</strong><br>
            <span class="text-xs text-gray-500">${feature.properties.category}</span><br>
            <span class="text-xs text-gray-500">${feature.properties.source}</span>
          </div>`,
          { sticky: true, className: 'rounded border-0 bg-white p-2 shadow-lg' },
        );
      }}
    />
  );
}
