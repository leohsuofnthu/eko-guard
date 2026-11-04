import { centroid } from '@turf/turf';
import type { Popup as LeafletPopup } from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, CircleMarker, ImageOverlay, Popup, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import { assessImpact, computeAccumulatedImpact } from '../../services/accumulatedImpact';
import { usePressureNearby } from '../../services/pressureLayers';
import { overlayUrl, useTreeCover } from '../../services/treeCover';
import type { PermitFeature } from '../../types';
import { ImpactDetail } from './ImpactDetail';

const COLOR = Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color]));
const MAX_DOTS_PER_SOURCE = 120;

interface Props {
  focus: PermitFeature;
  settings: ImpactSettings;
  onSettingsChange: (next: ImpactSettings) => void;
}

/** Radius ring, nearby-activity dots and the detail popup, all anchored to the selected permit. */
export function FocusImpactLayer({ focus, settings, onSettingsChange }: Props) {
  const popupRef = useRef<LeafletPopup | null>(null);
  // Open the popup after the fly-to animation (0.65 s) so auto-pan sees the final view.
  const [popupOpen, setPopupOpen] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setPopupOpen(true), 900);
    return () => window.clearTimeout(t);
  }, []);
  const pressure = usePressureNearby(focus, settings.radiusKm);
  const [lon, lat] = useMemo(() => centroid(focus).geometry.coordinates, [focus]);
  const tree = useTreeCover(focus.properties.id, lon, lat);
  const [showTrees, setShowTrees] = useState(true);

  const assessment = useMemo(() => {
    if (pressure.status !== 'ready') return null;
    const impact = computeAccumulatedImpact(focus, pressure.data.items, settings);
    return assessImpact(focus, impact, settings, pressure.data);
  }, [pressure, focus, settings]);

  // The popup grows once data arrives; let Leaflet re-measure and pan it fully into view.
  useEffect(() => {
    popupRef.current?.update();
  }, [assessment, settings]);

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
        pathOptions={{ color: '#111827', weight: 1.5, dashArray: '6 6', fillOpacity: 0.03 }}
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
      {popupOpen ? (
      <Popup
        ref={popupRef}
        position={[lat, lon]}
        minWidth={280}
        maxWidth={300}
        closeOnClick={false}
        autoPan
        keepInView
        autoPanPaddingTopLeft={[20, 70]}
        autoPanPaddingBottomRight={[20, 20]}
      >
        <div className="max-h-[42vh] overflow-y-auto pr-1">
          <ImpactDetail
            focus={focus}
            assessment={assessment}
            settings={settings}
            onSettingsChange={onSettingsChange}
            treeCover={{ state: tree.state, analyze: tree.analyze, show: showTrees, onShowChange: setShowTrees }}
          />
        </div>
      </Popup>
      ) : null}
    </>
  );
}
