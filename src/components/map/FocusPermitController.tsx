import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

import type { PermitCollection } from '../../types';

interface FocusPermitControllerProps {
  permitId: string | null;
  /** Incremented on each click so re-selecting the same alert still flies */
  focusToken: number;
  permits: PermitCollection;
  /** Frame this much surrounding area so the whole circle is visible; re-frames when the radius changes. */
  radiusKm?: number;
}

export function FocusPermitController({
  permitId,
  focusToken,
  permits,
  radiusKm,
}: FocusPermitControllerProps) {
  const map = useMap();

  useEffect(() => {
    if (!permitId) return;

    const feature = permits.features.find((f) => f.properties.id === permitId);
    if (!feature?.geometry) return;

    const layer = L.geoJSON(feature);
    const bounds = layer.getBounds();
    if (!bounds.isValid()) return;
    if (radiusKm) {
      const { lat, lng } = bounds.getCenter();
      const dLat = radiusKm / 111;
      const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
      bounds.extend([
        [lat - dLat, lng - dLng],
        [lat + dLat, lng + dLng],
      ]);
    }

    // One smooth flight from wherever the map is (the overview included) to the permit and its circle.
    map.flyToBounds(bounds, {
      padding: [32, 32],
      maxZoom: 17,
      duration: 0.9,
    });
  }, [permitId, focusToken, permits, radiusKm, map]);

  return null;
}
