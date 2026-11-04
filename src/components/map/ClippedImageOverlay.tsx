import type { ImageOverlay as LeafletImageOverlay, LatLngBoundsExpression } from 'leaflet';
import { useCallback, useEffect, useRef } from 'react';
import { ImageOverlay, useMap } from 'react-leaflet';

interface Props {
  url: string;
  bounds: LatLngBoundsExpression;
  zIndex: number;
  opacity?: number;
  className?: string;
  /** Centre and radius of the circle the image is cut to. */
  lat: number;
  lon: number;
  radiusKm: number;
}

/**
 * An image overlay cut to a circle with CSS `clip-path`, so layers computed for the largest radius follow the radius
 * slider without being recomputed. The circle is measured in screen pixels at the current zoom and re-measured after
 * every zoom or move; during a zoom animation the browser scales the clip together with the image.
 */
export function ClippedImageOverlay({ url, bounds, zIndex, opacity = 1, className, lat, lon, radiusKm }: Props) {
  const map = useMap();
  const ref = useRef<LeafletImageOverlay | null>(null);

  const clip = useCallback(() => {
    const layer = ref.current;
    const img = layer?.getElement();
    if (!layer || !img) return;
    const topLeft = map.latLngToLayerPoint(layer.getBounds().getNorthWest());
    const centre = map.latLngToLayerPoint([lat, lon]);
    const dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
    const edge = map.latLngToLayerPoint([lat, lon + dLng]);
    const r = Math.abs(edge.x - centre.x);
    img.style.clipPath = `circle(${r}px at ${centre.x - topLeft.x}px ${centre.y - topLeft.y}px)`;
  }, [map, lat, lon, radiusKm]);

  useEffect(() => {
    clip();
    map.on('zoomend moveend viewreset resize', clip);
    return () => {
      map.off('zoomend moveend viewreset resize', clip);
    };
  }, [map, clip]);

  return <ImageOverlay ref={ref} url={url} bounds={bounds} opacity={opacity} zIndex={zIndex} interactive={false} className={className} />;
}
