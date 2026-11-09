import L from 'leaflet';
import { CircleMarker, Marker, Tooltip, useMap } from 'react-leaflet';
import { useEffect, useMemo } from 'react';

import {
  heatColor,
  heatRadius,
  type HeatCluster,
} from '../../services/heatClusters';
import { rankBand, type RankBand, type RankGroup } from '../../services/rankFeed';
import { REGION_PRESETS } from '../../config/regions';

interface HeatOverviewLayerProps {
  clusters: HeatCluster[];
  activeClusterId: string | null;
  onSelectCluster: (cluster: HeatCluster) => void;
  /** The places to look at first, from the ranked list. Drawn as numbered pins over the quiet background circles. */
  pins?: RankGroup[];
  onSelectPin?: (permitId: string) => void;
}

const PIN_COLOR: Record<RankBand, { bg: string; fg: string }> = {
  first: { bg: '#c23b21', fg: '#ffffff' },
  next: { bg: '#e8a33d', fg: '#161d1a' },
  later: { bg: '#9aa8a2', fg: '#ffffff' },
};

/** A round badge with the rank in it. Only numbers go into the HTML; place names stay in the React tooltip. */
function pinIcon(rank: number): L.DivIcon {
  const c = PIN_COLOR[rankBand(rank)];
  return L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${c.bg};color:${c.fg};border:2px solid #fff;box-shadow:0 2px 6px rgba(10,51,41,.45);display:grid;place-items:center;font:700 11px Inter,system-ui,sans-serif">${rank}</div>`,
  });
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
  pins = [],
  onSelectPin,
}: HeatOverviewLayerProps) {
  const icons = useMemo(() => new Map(pins.map((g) => [g.place, pinIcon(g.best.rank)])), [pins]);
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
              // Quiet background: the numbered pins are what to read, the circles only show where notices gather.
              fillOpacity: active ? 0.7 : 0.3,
              weight: active ? 3 : 1,
              opacity: active ? 0.95 : 0.7,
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
      {pins.map((g) =>
        g.best.lat != null && g.best.lon != null ? (
          <Marker
            key={`pin:${g.place}`}
            position={[g.best.lat, g.best.lon]}
            icon={icons.get(g.place)}
            zIndexOffset={Math.round(g.best.rank * 10)}
            eventHandlers={{
              click: (e) => {
                e.originalEvent.stopPropagation();
                onSelectPin?.(g.best.id);
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -14]} opacity={0.95}>
              <span className="text-xs font-semibold">
                {g.place} · rank {g.best.rank}
                {g.soonest != null && g.soonest > 0 ? ` · ${g.soonest} d left` : ''}
              </span>
            </Tooltip>
          </Marker>
        ) : null,
      )}
    </>
  );
}
