import { GeoJSON } from 'react-leaflet';
import type { Layer, PathOptions } from 'leaflet';

import type { HabitatLayerId, ProtectedZoneCollection } from '../../types';

const birdStyle: PathOptions = {
  color: '#059669',
  fillColor: '#34d399',
  weight: 2,
  fillOpacity: 0.15,
  dashArray: '6, 6',
};

const peatlandStyle: PathOptions = {
  color: '#0e7490',
  fillColor: '#22d3ee',
  weight: 2,
  fillOpacity: 0.18,
  dashArray: '4, 8',
};

function styleForLayer(layerId: HabitatLayerId | undefined): PathOptions {
  return layerId === 'peatlands' ? peatlandStyle : birdStyle;
}

interface ProtectedZoneLayerProps {
  data: ProtectedZoneCollection;
}

export function ProtectedZoneLayer({ data }: ProtectedZoneLayerProps) {
  return (
    <GeoJSON
      key={
        data.features.length === 0
          ? 'habitats-empty'
          : data.features
              .map((f) => `${String(f.id ?? f.properties.name)}:${f.properties.layerId}`)
              .join('|')
      }
      data={data}
      style={(feature) =>
        styleForLayer(feature?.properties?.layerId as HabitatLayerId | undefined)
      }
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
