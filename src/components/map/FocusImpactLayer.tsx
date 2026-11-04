import { useMemo } from 'react';
import { Circle, CircleMarker, ImageOverlay, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { overlayUrl } from '../../services/treeCover';

const COLOR = Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color]));
const MAX_DOTS_PER_SOURCE = 120;

interface Props {
  analysis: FocusAnalysis;
  settings: ImpactSettings;
}

/** Radius ring, satellite overlay and nearby-activity dots for the selected permit. The details live in the side panel. */
export function FocusImpactLayer({ analysis, settings }: Props) {
  const { lon, lat, assessment, tree, showTrees } = analysis;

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
      {tree.state.status === 'ready' && showTrees ? (
        <ImageOverlay url={overlayUrl(tree.state.meta)} bounds={tree.state.meta.bounds} opacity={0.9} interactive={false} />
      ) : null}
      <Circle
        center={[lat, lon]}
        radius={settings.radiusKm * 1000}
        pathOptions={{ color: '#ffffff', weight: 2, dashArray: '7 6', fillOpacity: 0 }}
        interactive={false}
      />
      {dots.map((r, i) => (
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
      ))}
    </>
  );
}
