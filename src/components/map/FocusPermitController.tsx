import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';

import type { PermitCollection } from '../../types';

interface FocusPermitControllerProps {
  permitId: string | null;
  /** Incremented on each click so re-selecting the same alert still flies */
  focusToken: number;
  permits: PermitCollection;
}

export function FocusPermitController({
  permitId,
  focusToken,
  permits,
}: FocusPermitControllerProps) {
  const map = useMap();

  useEffect(() => {
    if (!permitId) return;

    const feature = permits.features.find((f) => f.properties.id === permitId);
    if (!feature?.geometry) return;

    const layer = L.geoJSON(feature);
    const bounds = layer.getBounds();
    if (!bounds.isValid()) return;

    map.flyToBounds(bounds, {
      padding: [60, 60],
      maxZoom: 15,
      duration: 0.85,
    });
  }, [permitId, focusToken, permits, map]);

  return null;
}
