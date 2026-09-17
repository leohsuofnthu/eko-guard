import { MapContainer as LeafletMap, TileLayer, ZoomControl } from 'react-leaflet';

import type { PermitCollection, ProtectedZoneCollection } from '../../types';
import { FocusPermitController } from './FocusPermitController';
import { MapLegend } from './MapLegend';
import { PermitsLayer } from './PermitsLayer';
import { ProtectedZoneLayer } from './ProtectedZoneLayer';

const MAP_CENTER: [number, number] = [57.7126, 26.505];
const MAP_ZOOM = 12;

interface MapViewProps {
  protectedZones: ProtectedZoneCollection;
  permits: PermitCollection;
  focusPermitId: string | null;
  focusToken: number;
}

export function MapView({
  protectedZones,
  permits,
  focusPermitId,
  focusToken,
}: MapViewProps) {
  return (
    <div className="relative min-h-0 flex-1 bg-gray-100">
      <LeafletMap
        center={MAP_CENTER}
        zoom={MAP_ZOOM}
        zoomControl={false}
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <ZoomControl position="topleft" />
        {/* Satellite base + soft place labels — clearer than OpenTopo for forest demos */}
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
        <ProtectedZoneLayer data={protectedZones} />
        <PermitsLayer data={permits} />
        <FocusPermitController
          permitId={focusPermitId}
          focusToken={focusToken}
          permits={permits}
        />
      </LeafletMap>
      <MapLegend />
    </div>
  );
}
