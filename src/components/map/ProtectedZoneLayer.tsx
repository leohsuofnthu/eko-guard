import { GeoJSON } from 'react-leaflet';
import type { Layer, PathOptions } from 'leaflet';

import type { ProtectedZoneCollection } from '../../types';

const zoneStyle: PathOptions = {
  color: '#059669',
  fillColor: '#34d399',
  weight: 2,
  fillOpacity: 0.15,
  dashArray: '6, 6',
};

interface ProtectedZoneLayerProps {
  data: ProtectedZoneCollection;
}

export function ProtectedZoneLayer({ data }: ProtectedZoneLayerProps) {
  return (
    <GeoJSON
      data={data}
      style={zoneStyle}
      onEachFeature={(feature, layer: Layer) => {
        layer.bindTooltip(
          `<div class="font-sans text-sm">
            <strong class="text-emerald-700">${feature.properties.name}</strong><br>
            <span class="text-xs text-gray-500">${feature.properties.source}</span>
          </div>`,
          { sticky: true, className: 'rounded border-0 bg-white p-2 shadow-lg' },
        );
      }}
    />
  );
}
