import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GeoJSON } from 'react-leaflet';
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
  data: PermitCollection;
  focusPermitId?: string | null;
  focusToken?: number;
  onSelect?: (permitId: string) => void;
}

export function PermitsLayer({
  data,
  focusPermitId = null,
  focusToken = 0,
  onSelect,
}: PermitsLayerProps) {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const layersById = useRef(new Map<string, Layer>());
  const focusIdRef = useRef(focusPermitId);
  focusIdRef.current = focusPermitId;

  const dataKey = useMemo(
    () => (data.features.length === 0 ? 'permits-empty' : data.features.map((f) => f.properties.id).join('|')),
    [data],
  );

  // Stable between renders: react-leaflet restyles every feature whenever `style` is a new function.
  const style = useCallback(
    (feature?: Feature) => {
      const props = (feature as Feature<PolygonGeometry, PermitProperties>).properties;
      return getPermitStyle(props.status, props.workCode, styleModeFor(props.id, focusPermitId));
    },
    [focusPermitId],
  );

  useEffect(() => {
    layersById.current.clear();
  }, [dataKey]);

  useEffect(() => {
    let cancelled = false;
    let opened = false;
    let tries = 0;

    const applyAll = () => {
      if (cancelled) return;
      for (const feature of data.features) {
        const layer = layersById.current.get(feature.properties.id);
        if (!layer) continue;
        const mode = styleModeFor(feature.properties.id, focusPermitId);
        const path = layer as Path;
        path.setStyle(
          getPermitStyle(feature.properties.status, feature.properties.workCode, mode),
        );
        if (mode === 'focused' && 'bringToFront' in path) {
          path.bringToFront();
        }
      }

      if (!focusPermitId || opened) return;
      const layer = layersById.current.get(focusPermitId);
      if (!layer) {
        tries += 1;
        if (tries < 24) window.setTimeout(applyAll, 50);
        return;
      }
      opened = true;
    };

    const t = window.setTimeout(applyAll, focusPermitId ? 400 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [focusPermitId, focusToken, data]);

  return (
    <GeoJSON
      key={dataKey}
      data={data}
      style={style}
      onEachFeature={(feature, layer: Layer) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>)
          .properties;
        const isConflict = props.status === 'conflict';

        layersById.current.set(props.id, layer);

        layer.on({
          mouseover: (e) => {
            const target = e.target as Path;
            const mode = styleModeFor(props.id, focusIdRef.current);
            if (mode === 'dimmed') return;
            target.setStyle({
              ...getPermitStyle(props.status, props.workCode, mode),
              fillOpacity: isConflict || mode === 'focused' ? 0.85 : 0.65,
              weight: mode === 'focused' ? 5 : isConflict ? 4 : 3,
            });
            if (typeof target.bringToFront === 'function') target.bringToFront();
          },
          mouseout: (e) => {
            const target = e.target as Path;
            target.setStyle(
              getPermitStyle(
                props.status,
                props.workCode,
                styleModeFor(props.id, focusIdRef.current),
              ),
            );
          },
          click: () => onSelectRef.current?.(props.id),
        });
      }}
    />
  );
}
