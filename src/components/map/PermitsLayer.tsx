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
  const focusIdRef = useRef(focusPermitId);
  focusIdRef.current = focusPermitId;

  const dataKey =
    data.features.length === 0
      ? 'permits-empty'
      : data.features.map((f) => f.properties.id).join('|');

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
      if ('openPopup' in layer && typeof layer.openPopup === 'function') {
        layer.openPopup();
      }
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
      style={(feature) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>)
          .properties;
        return getPermitStyle(
          props.status,
          props.workCode,
          styleModeFor(props.id, focusPermitId),
        );
      }}
      onEachFeature={(feature, layer: Layer) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>)
          .properties;
        const isConflict = props.status === 'conflict';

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
