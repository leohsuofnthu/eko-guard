import { useEffect, useRef } from 'react';
import { GeoJSON } from 'react-leaflet';
import type { Layer, Path, PathOptions } from 'leaflet';
import type { Feature } from 'geojson';

import {
  UNKNOWN_WORK_CODE_COLORS,
  WORK_CODE_MAP_COLORS,
} from '../../config/fellingTypes';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { PermitCollection, PermitProperties, PolygonGeometry } from '../../types';

function getPermitStyle(
  status: PermitProperties['status'],
  workCode?: string,
  focused = false,
): PathOptions {
  const palette =
    workCode && WORK_CODE_MAP_COLORS[workCode]
      ? WORK_CODE_MAP_COLORS[workCode]
      : UNKNOWN_WORK_CODE_COLORS;

  if (status === 'conflict') {
    return {
      color: focused ? '#fde047' : '#dc2626',
      fillColor: palette.fill,
      weight: focused ? 4 : 2,
      fillOpacity: focused ? 0.7 : 0.5,
      opacity: focused ? 1 : 0.9,
    };
  }
  return {
    color: focused ? '#fde047' : palette.stroke,
    fillColor: palette.fill,
    weight: focused ? 3.5 : 1.5,
    fillOpacity: focused ? 0.65 : 0.42,
    opacity: 0.9,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPopupContent(
  props: PermitProperties,
  reasonState?: 'loading' | 'ready' | 'missing',
): string {
  const isConflict = props.status === 'conflict';
  const badge = isConflict
    ? '<span class="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded border border-red-200">CONFLICT</span>'
    : '<span class="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded border border-green-200">CLEARED</span>';

  let reasonHtml = '';
  if (props.reason) {
    reasonHtml = `<div class="mt-2 pt-2 border-t border-gray-100">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Decision reason (otsuse põhjendus)</p>
        <p class="text-xs text-gray-600 leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">${escapeHtml(props.reason)}</p>
      </div>`;
  } else if (reasonState === 'loading') {
    reasonHtml = `<div class="mt-2 pt-2 border-t border-gray-100">
        <p class="text-[11px] text-gray-400">Loading decision reason…</p>
      </div>`;
  } else if (reasonState === 'missing') {
    reasonHtml = `<div class="mt-2 pt-2 border-t border-gray-100">
        <p class="text-[11px] text-gray-400">No decision reason available.</p>
      </div>`;
  }

  return `
    <div class="font-sans min-w-[240px] max-w-[320px]">
      <div class="flex justify-between items-center mb-2 border-b border-gray-100 pb-2 gap-2">
        <strong class="text-gray-800 text-base">${escapeHtml(props.id)}</strong>
        ${badge}
      </div>
      <div class="text-sm text-gray-600 space-y-1">
        <p><strong>Type:</strong> ${escapeHtml(props.type)}</p>
        <p><strong>Area:</strong> ${escapeHtml(props.area)}</p>
        ${props.volumeM3 != null ? `<p><strong>Volume:</strong> ${props.volumeM3} m³</p>` : ''}
        <p><strong>Applicant:</strong> ${escapeHtml(props.applicant)}</p>
        ${props.cadastralNr ? `<p><strong>Cadastral:</strong> ${escapeHtml(props.cadastralNr)}</p>` : ''}
        ${props.compartmentNr ? `<p><strong>Compartment:</strong> ${escapeHtml(props.compartmentNr)}</p>` : ''}
        ${props.decision ? `<p><strong>Decision:</strong> ${escapeHtml(props.decision)}</p>` : ''}
        ${props.approvedAt ? `<p><strong>Approved:</strong> ${escapeHtml(props.approvedAt)}</p>` : ''}
        ${props.validUntil ? `<p><strong>Valid until:</strong> ${escapeHtml(props.validUntil)}</p>` : ''}
        ${
          isConflict && props.overlapPercent
            ? `<p><strong>Overlap:</strong> ${props.overlapPercent}%${
                props.conflictZoneName
                  ? ` — ${escapeHtml(props.conflictZoneName)}`
                  : ''
              }</p>`
            : ''
        }
      </div>
      ${reasonHtml}
    </div>`;
}

interface PermitsLayerProps {
  data: PermitCollection;
  focusPermitId?: string | null;
  focusToken?: number;
}

export function PermitsLayer({
  data,
  focusPermitId = null,
  focusToken = 0,
}: PermitsLayerProps) {
  const layersById = useRef(new Map<string, Layer>());

  const dataKey =
    data.features.length === 0
      ? 'permits-empty'
      : data.features.map((f) => f.properties.id).join('|');

  useEffect(() => {
    layersById.current.clear();
  }, [dataKey]);

  useEffect(() => {
    if (!focusPermitId) return;

    let cancelled = false;
    let opened = false;
    let tries = 0;

    const tryOpen = () => {
      if (cancelled || opened) return;
      const layer = layersById.current.get(focusPermitId);
      const feature = data.features.find((f) => f.properties.id === focusPermitId);
      if (!layer || !feature) {
        tries += 1;
        if (tries < 20) window.setTimeout(tryOpen, 50);
        return;
      }

      opened = true;
      const path = layer as Path;
      const props = feature.properties;
      path.setStyle(getPermitStyle(props.status, props.workCode, true));
      if ('bringToFront' in path && typeof path.bringToFront === 'function') {
        path.bringToFront();
      }
      if ('openPopup' in layer && typeof layer.openPopup === 'function') {
        layer.openPopup();
      }
    };

    // After flyToBounds starts (FocusPermitController ~700ms)
    const t = window.setTimeout(tryOpen, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
      const layer = layersById.current.get(focusPermitId);
      const feature = data.features.find((f) => f.properties.id === focusPermitId);
      if (layer && feature) {
        (layer as Path).setStyle(
          getPermitStyle(feature.properties.status, feature.properties.workCode, false),
        );
      }
    };
  }, [focusPermitId, focusToken, data]);

  return (
    <GeoJSON
      key={dataKey}
      data={data}
      style={(feature) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>)
          .properties;
        return getPermitStyle(
          props.status,
          props.workCode,
          props.id === focusPermitId,
        );
      }}
      onEachFeature={(feature, layer: Layer) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>)
          .properties;
        const isConflict = props.status === 'conflict';
        const baseStyle = getPermitStyle(props.status, props.workCode);

        layersById.current.set(props.id, layer);

        const liveProps = { ...props };
        layer.bindPopup(buildPopupContent(liveProps), {
          className: 'rounded-xl border-0 shadow-xl',
          maxWidth: 340,
          autoPan: true,
        });

        layer.on({
          popupopen: () => {
            if (liveProps.reason) return;
            layer.setPopupContent(buildPopupContent(liveProps, 'loading'));
            void fetchPermitDecisionReason(liveProps.id).then((reason) => {
              if (reason) {
                liveProps.reason = reason;
                layer.setPopupContent(buildPopupContent(liveProps, 'ready'));
              } else {
                layer.setPopupContent(buildPopupContent(liveProps, 'missing'));
              }
            });
          },
          mouseover: (e) => {
            const target = e.target as Path;
            target.setStyle({
              ...baseStyle,
              fillOpacity: isConflict ? 0.85 : 0.65,
              weight: isConflict ? 4 : 3,
            });
            if (typeof target.bringToFront === 'function') target.bringToFront();
          },
          mouseout: (e) => {
            const target = e.target as Path;
            target.setStyle(
              getPermitStyle(
                props.status,
                props.workCode,
                props.id === focusPermitId,
              ),
            );
          },
          click: (e) => {
            const target = e.target as Layer;
            if ('openPopup' in target && typeof target.openPopup === 'function') {
              target.openPopup();
            }
          },
        });
      }}
    />
  );
}
