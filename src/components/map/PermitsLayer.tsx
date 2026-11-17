import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GeoJSON } from 'react-leaflet';
import type L from 'leaflet';
import type { Layer, Path, PathOptions } from 'leaflet';
import type { Feature } from 'geojson';

import {
  UNKNOWN_WORK_CODE_COLORS,
  WORK_CODE_MAP_COLORS,
} from '../../config/fellingTypes';
import type { PermitCollection, PermitProperties, PolygonGeometry } from '../../types';

function getPermitStyle(
  status: PermitProperties['status'],
  workCode?: string,
  mode: 'normal' | 'focused' | 'dimmed' = 'normal',
): PathOptions {
  const palette =
    workCode && WORK_CODE_MAP_COLORS[workCode]
      ? WORK_CODE_MAP_COLORS[workCode]
      : UNKNOWN_WORK_CODE_COLORS;

  if (mode === 'focused') {
    return {
      color: '#facc15',
      fillColor: palette.fill,
      weight: 5,
      fillOpacity: 0.78,
      opacity: 1,
    };
  }

  if (mode === 'dimmed') {
    return {
      color: status === 'conflict' ? '#f87171' : palette.stroke,
      fillColor: palette.fill,
      weight: 1,
      fillOpacity: 0.12,
      opacity: 0.35,
    };
  }

  if (status === 'conflict') {
    return {
      color: '#dc2626',
      fillColor: palette.fill,
      weight: 2,
      fillOpacity: 0.5,
      opacity: 0.9,
    };
  }
  return {
    color: palette.stroke,
    fillColor: palette.fill,
    weight: 1.5,
    fillOpacity: 0.42,
    opacity: 0.9,
  };
}

function styleModeFor(
  permitId: string,
  focusPermitId: string | null,
): 'normal' | 'focused' | 'dimmed' {
  if (!focusPermitId) return 'normal';
  return permitId === focusPermitId ? 'focused' : 'dimmed';
}

interface PermitsLayerProps {
  /** Every loaded notice. The map shapes are made once from this and kept while it is the same load. */
  base: PermitCollection;
  /** The notices the filters let through (same ids, possibly re-annotated); the rest are taken off the map. */
  shown: PermitCollection;
  focusPermitId?: string | null;
  focusToken?: number;
  onSelect?: (permitId: string) => void;
}

/**
 * Notice outlines. A filter change adds or removes only the shapes it affects and restyles the rest, instead of
 * rebuilding all ~2,000 SVG paths (which cost 100–250 ms a click). The selected notice is always shown.
 */
export function PermitsLayer({ base, shown, focusPermitId = null, focusToken = 0, onSelect }: PermitsLayerProps) {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const layersById = useRef(new Map<string, Path>());
  const groupRef = useRef<L.GeoJSON | null>(null);
  const focusIdRef = useRef(focusPermitId);
  focusIdRef.current = focusPermitId;
  // Current properties per id, read by the hover handlers so they never use a stale status.
  const propsById = useRef(new Map<string, PermitProperties>());

  const baseKey = useMemo(() => {
    loadCounter += 1;
    return `permits-${loadCounter}`;
  }, [base]);

  const shownById = useMemo(() => new Map(shown.features.map((f) => [f.properties.id, f.properties])), [shown]);

  const styleFor = (p: PermitProperties) => getPermitStyle(p.status, p.workCode, styleModeFor(p.id, focusIdRef.current));

  // Stable for one load: react-leaflet restyles every feature whenever `style` is a new function.
  const style = useCallback(
    (feature?: Feature) => styleFor((feature as Feature<PolygonGeometry, PermitProperties>).properties),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseKey],
  );

  useEffect(() => {
    layersById.current.clear();
  }, [baseKey]);

  // Add, remove and restyle against the filtered set and the selection.
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    for (const [id, layer] of layersById.current) {
      const props = shownById.get(id) ?? (id === focusPermitId ? propsById.current.get(id) : undefined);
      if (!props) {
        if (group.hasLayer(layer)) group.removeLayer(layer);
        continue;
      }
      propsById.current.set(id, props);
      if (!group.hasLayer(layer)) group.addLayer(layer);
      const mode = styleModeFor(id, focusPermitId);
      layer.setStyle(getPermitStyle(props.status, props.workCode, mode));
      if (mode === 'focused') layer.bringToFront();
    }
  }, [shownById, focusPermitId, focusToken, baseKey]);

  return (
    <GeoJSON
      key={baseKey}
      ref={groupRef}
      data={base}
      style={style}
      onEachFeature={(feature, layer: Layer) => {
        const initial = (feature as Feature<PolygonGeometry, PermitProperties>).properties;
        const id = initial.id;
        layersById.current.set(id, layer as Path);
        if (!propsById.current.has(id)) propsById.current.set(id, initial);

        layer.on({
          mouseover: (e) => {
            const target = e.target as Path;
            const props = propsById.current.get(id) ?? initial;
            const mode = styleModeFor(id, focusIdRef.current);
            if (mode === 'dimmed') return;
            const isConflict = props.status === 'conflict';
            target.setStyle({
              ...getPermitStyle(props.status, props.workCode, mode),
              fillOpacity: isConflict || mode === 'focused' ? 0.85 : 0.65,
              weight: mode === 'focused' ? 5 : isConflict ? 4 : 3,
            });
            if (typeof target.bringToFront === 'function') target.bringToFront();
          },
          mouseout: (e) => {
            (e.target as Path).setStyle(styleFor(propsById.current.get(id) ?? initial));
          },
          click: () => onSelectRef.current?.(id),
        });
      }}
    />
  );
}

let loadCounter = 0;
