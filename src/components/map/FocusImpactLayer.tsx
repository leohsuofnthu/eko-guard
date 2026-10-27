import { centroid } from '@turf/turf';
import type { Popup as LeafletPopup } from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, CircleMarker, Popup, Tooltip } from 'react-leaflet';

import { PRESSURE_SOURCES, type ImpactSettings } from '../../config/accumulatedImpact';
import {
  assessImpact,
  computeAccumulatedImpact,
  permitsToItems,
} from '../../services/accumulatedImpact';
import { usePressureNearby } from '../../services/pressureLayers';
import type { PermitCollection, PermitFeature } from '../../types';
import { ImpactDetail } from './ImpactDetail';

const COLOR = Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color]));
const MAX_DOTS = 200;

interface Props {
  focus: PermitFeature;
  permits: PermitCollection;
  settings: ImpactSettings;
  onSettingsChange: (next: ImpactSettings) => void;
}

/** Radius ring, nearby-activity dots and the detail popup, all anchored to the selected permit. */
export function FocusImpactLayer({ focus, permits, settings, onSettingsChange }: Props) {
  const popupRef = useRef<LeafletPopup | null>(null);
  // Open the popup after the fly-to animation (0.65 s) so auto-pan sees the final view.
  const [popupOpen, setPopupOpen] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setPopupOpen(true), 900);
    return () => window.clearTimeout(t);
  }, []);
  const pressure = usePressureNearby(focus);
  const [lon, lat] = useMemo(() => centroid(focus).geometry.coordinates, [focus]);
  const focusId = focus.properties.id;

  const assessment = useMemo(() => {
    if (pressure.status !== 'ready') return null;
    const items = [...permitsToItems(permits, focusId), ...pressure.data.items];
    const impact = computeAccumulatedImpact(focus, items, settings);
    return assessImpact(focus, impact, settings, pressure.data);
  }, [pressure, permits, focus, focusId, settings]);

  // The popup grows once data arrives; let Leaflet re-measure and pan it fully into view.
  useEffect(() => {
    popupRef.current?.update();
  }, [assessment, settings]);

  // Other permits are already drawn as polygons; mark everything else.
  const dots = assessment?.impact.inRange.filter((r) => r.item.source !== 'permit').slice(0, MAX_DOTS) ?? [];

  return (
    <>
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
          radius={5}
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
          />
        </div>
      </Popup>
      ) : null}
    </>
  );
}
