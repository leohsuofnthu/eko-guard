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
        <TileLayer
          url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
          attribution='Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA) | EKO-Guard'
          maxZoom={17}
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
