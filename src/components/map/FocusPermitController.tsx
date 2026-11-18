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

    // One smooth flight from wherever the map is (the overview included) to the permit and its circle. On a phone the
    // map can be hidden (zero size) while the list shows: fly once it is shown and has a size again.
    const opts = { padding: [32, 32] as [number, number], maxZoom: 17 };
    if (map.getSize().x > 0) {
      map.flyToBounds(bounds, { ...opts, duration: 0.9 });
      return;
    }
    // Hidden on a phone: when the map is shown it is already at the permit, no flight needed.
    const jump = () => map.fitBounds(bounds, { ...opts, animate: false });
    map.once('resize', jump);
    return () => {
      map.off('resize', jump);
    };
  }, [permitId, focusToken, permits, radiusKm, map]);

  return null;
}
