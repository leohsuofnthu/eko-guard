import { useMemo } from 'react';
import { Circle, CircleMarker, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import type { OverlayKey } from '../../config/basemaps';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { resultImageUrl } from '../../services/treeCover';
import { ClippedImageOverlay } from './ClippedImageOverlay';

const COLOR = Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color]));
const MAX_DOTS_PER_SOURCE = 120;
/** Stacking order of the satellite layers: trees at the bottom, notice outlines on top. */
const SATELLITE_LAYERS: Exclude<OverlayKey, 'dots'>[] = ['trees', 'open_notice', 'open_free', 'outlines'];

interface Props {
  analysis: FocusAnalysis;
  settings: ImpactSettings;
}

/** Radius ring, satellite layers and nearby-activity dots for the selected permit. The details live in the side panel. */
export function FocusImpactLayer({ analysis, settings }: Props) {
  const { lon, lat, assessment, tree, layers } = analysis;
  const meta = tree.state.status === 'ready' ? tree.state.meta : null;

  // Heaviest items per source, so hundreds of notices cannot hide mining, peat or species.
  const dots = useMemo(() => {
    const perSource = new Map<string, number>();
    return (assessment?.impact.inRange ?? []).filter((r) => {
      const n = perSource.get(r.item.source) ?? 0;
      perSource.set(r.item.source, n + 1);
      return n < MAX_DOTS_PER_SOURCE;
    });
  }, [assessment]);

  return (
    <>
      {meta
        ? meta.layers
          ? SATELLITE_LAYERS.map((key, i) =>
              layers[key] && meta.layers?.[key] ? (
                <ClippedImageOverlay
                  key={key}
                  url={resultImageUrl(meta, meta.layers[key]!)}
                  bounds={meta.bounds}
                  zIndex={10 + i}
                  className="layer-fade"
                  lat={lat}
                  lon={lon}
                  radiusKm={settings.radiusKm}
                />
              ) : null,
            )
          : layers.trees
            ? // older result: one combined image, shown with the "Trees now" toggle
              [
                <ClippedImageOverlay
                  key="legacy"
                  url={resultImageUrl(meta, 'overlay.png')}
                  bounds={meta.bounds}
                  zIndex={10}
                  opacity={0.9}
                  lat={lat}
                  lon={lon}
                  radiusKm={settings.radiusKm}
                />,
              ]
            : null
        : null}
      <Circle
        center={[lat, lon]}
        radius={settings.radiusKm * 1000}
        pathOptions={{ color: '#ffffff', weight: 2, dashArray: '7 6', fillOpacity: 0 }}
        interactive={false}
      />
      {layers.dots
        ? dots.map((r, i) => (
            <CircleMarker
              key={i}
              center={[r.item.lat, r.item.lon]}
              radius={r.item.source === 'permit' || r.item.source === 'clearcut' ? 3.5 : 5.5}
              pathOptions={{
                color: '#fff',
                weight: 1,
                fillColor: COLOR[r.item.source],
                fillOpacity: 0.85,
              }}
            >
              <Tooltip>{`${r.item.label} · ${r.km.toFixed(1)} km`}</Tooltip>
            </CircleMarker>
          ))
        : null}
    </>
  );
}
