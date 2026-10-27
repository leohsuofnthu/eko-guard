import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

import type { PermitCollection } from '../../types';

interface FocusPermitControllerProps {
  permitId: string | null;
  /** Incremented on each click so re-selecting the same alert still flies */
  focusToken: number;
  permits: PermitCollection;
  /** Frame this much surrounding area so nearby activity is visible; read once per focus. */
  radiusKm?: number;
}

export function FocusPermitController({
  permitId,
  focusToken,
  permits,
  radiusKm,
}: FocusPermitControllerProps) {
  const map = useMap();
  const radiusRef = useRef(radiusKm);
  radiusRef.current = radiusKm;

  useEffect(() => {
    if (!permitId) return;

    const feature = permits.features.find((f) => f.properties.id === permitId);
    if (!feature?.geometry) return;

    const layer = L.geoJSON(feature);
    const bounds = layer.getBounds();
    if (!bounds.isValid()) return;
    if (radiusRef.current) {
      const { lat, lng } = bounds.getCenter();
      const dLat = radiusRef.current / 111;
      const dLng = radiusRef.current / (111 * Math.cos((lat * Math.PI) / 180));
      bounds.extend([
        [lat - dLat, lng - dLng],
        [lat + dLat, lng + dLng],
      ]);
    }

    map.flyToBounds(bounds, {
      padding: [48, 48],
      maxZoom: 17,
      duration: 0.65,
    });
  }, [permitId, focusToken, permits, map]);

  return null;
}
