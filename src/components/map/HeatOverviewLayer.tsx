import { CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { useEffect } from 'react';

import {
  heatColor,
  heatRadius,
  type HeatCluster,
} from '../../services/heatClusters';
import { REGION_PRESETS } from '../../config/regions';

interface HeatOverviewLayerProps {
  clusters: HeatCluster[];
  activeClusterId: string | null;
  onSelectCluster: (cluster: HeatCluster) => void;
}

/** Fit Estonia frame once when overview mounts. */
function FitEstonia() {
  const map = useMap();
  useEffect(() => {
    const e = REGION_PRESETS.estonia;
    map.setView(e.center, e.zoom, { animate: false });
  }, [map]);
  return null;
}

export function HeatOverviewLayer({
  clusters,
  activeClusterId,
  onSelectCluster,
}: HeatOverviewLayerProps) {
  return (
    <>
      <FitEstonia />
      {clusters.map((c) => {
        const active = c.id === activeClusterId;
        const color = heatColor(c.maxHarm, c.conflictCount);
        return (
          <CircleMarker
            key={c.id}
            center={[c.lat, c.lon]}
            radius={heatRadius(c.count) + (active ? 4 : 0)}
            pathOptions={{
              color: active ? '#fef08a' : color,
              fillColor: color,
              fillOpacity: active ? 0.85 : 0.55,
              weight: active ? 3 : 1.5,
              opacity: 0.95,
            }}
            eventHandlers={{
              click: (e) => {
                e.originalEvent.stopPropagation();
                onSelectCluster(c);
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -8]} opacity={0.95}>
              <span className="text-xs font-semibold">
                {c.count} permit{c.count === 1 ? '' : 's'} · harm up to {c.maxHarm}
                {c.conflictCount > 0 ? ` · ${c.conflictCount} conflict` : ''}
              </span>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}
