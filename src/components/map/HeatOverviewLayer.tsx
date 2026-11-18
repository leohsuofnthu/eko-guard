import L from 'leaflet';
import { CircleMarker, Marker, Tooltip, useMap } from 'react-leaflet';
import { memo, useMemo, useRef } from 'react';

import { trendOf, type AreaEntry, type Trend } from '../../services/areaReport';
import { rankBand, type RankBand, type RankGroup } from '../../services/rankFeed';

interface HeatOverviewLayerProps {
  /** Protected and designated areas from the nightly area report, drawn as pressure circles behind the pins. */
  areas?: AreaEntry[];
  /** The places to look at first, from the ranked list. Drawn as numbered pins over the circles. */
  pins?: RankGroup[];
  onSelectPin?: (permitId: string) => void;
}

/** Share of an area under felling notices since 2018: four steps, faint to strong. Areas under 5% are not drawn. */
export const PRESSURE_STEPS: { from: number; color: string; label: string }[] = [
  // One colour, light to dark: more red means more of the area under notices (a mixed palette confused testers).
  { from: 0.35, color: '#991b1b', label: '35% or more' },
  { from: 0.2, color: '#dc2626', label: '20–35%' },
  { from: 0.1, color: '#f97316', label: '10–20%' },
  { from: 0.05, color: '#fdba74', label: '5–10%' },
];
const stepFor = (share: number) => PRESSURE_STEPS.find((s) => share >= s.from) ?? null;
const TREND_WORDS: Record<Trend, string> = {
  rising: 'more cutting than the year before',
  falling: 'less cutting than the year before',
  steady: 'about the same as the year before',
  quiet: 'little cutting lately',
};

/** One protected area as a circle: size by area, colour by how much of it has been under notices since 2018. */
const AreaCircle = memo(function AreaCircle({ a }: { a: AreaEntry }) {
  const map = useMap();
  const step = stepFor(a.share2018)!;
  const pathOptions = useMemo(
    () => ({ color: step.color, weight: 1, opacity: 0.9, fillColor: step.color, fillOpacity: 0.35 }),
    [step.color],
  );
  const center = useMemo<[number, number]>(() => [a.lat, a.lon], [a.lat, a.lon]);
  const eventHandlers = useMemo(
    () => ({
      // Zoom into the area: from zoom 9 the map shows every notice shape there.
      click: () => map.flyTo([a.lat, a.lon], Math.max(map.getZoom(), 11), { duration: 0.8 }),
    }),
    [map, a.lat, a.lon],
  );
  const radius = Math.min(16, Math.max(4, 3 + Math.sqrt(a.ha) / 12));
  return (
    <CircleMarker center={center} radius={radius} pathOptions={pathOptions} eventHandlers={eventHandlers}>
      <Tooltip direction="top" offset={[0, -6]} opacity={0.95}>
        <span className="block text-small font-semibold">{a.name}</span>
        <span className="block text-caption">
          {Math.round(a.share2018 * 100)}% under felling notices since 2018 · {TREND_WORDS[trendOf(a)]}
        </span>
      </Tooltip>
    </CircleMarker>
  );
});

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

export const HeatOverviewLayer = memo(function HeatOverviewLayer({ areas = [], pins = [], onSelectPin }: HeatOverviewLayerProps) {
  const icons = useMemo(() => new Map(pins.map((g) => [g.place, pinIcon(g.best.rank)])), [pins]);
  // Handler through a ref, so a parent re-render with a new function does not touch every pin.
  const selectPin = useRef(onSelectPin);
  selectPin.current = onSelectPin;
  const shown = useMemo(() => areas.filter((a) => a.share2018 >= PRESSURE_STEPS[PRESSURE_STEPS.length - 1].from), [areas]);
  return (
    <>
      {shown.map((a) => (
        <AreaCircle key={a.id} a={a} />
      ))}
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
                selectPin.current?.(g.best.id);
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -14]} opacity={0.95}>
              <span className="text-small font-semibold">
                {g.place} · rank {g.best.rank}
                {g.soonest != null && g.soonest > 0 ? ` · ${g.soonest} d left` : ''}
              </span>
            </Tooltip>
          </Marker>
        ) : null,
      )}
    </>
  );
},
// Handlers are read through refs, so only the data decides whether this re-renders.
(a, b) => a.areas === b.areas && a.pins === b.pins);
