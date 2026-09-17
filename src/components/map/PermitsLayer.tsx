import { GeoJSON } from 'react-leaflet';
import type { Layer, PathOptions } from 'leaflet';
import type { Feature } from 'geojson';

import type { PermitCollection, PermitProperties, PolygonGeometry } from '../../types';

function getPermitStyle(status: PermitProperties['status']): PathOptions {
  if (status === 'conflict') {
    return {
      color: '#b91c1c',
      fillColor: '#ef4444',
      weight: 3,
      fillOpacity: 0.55,
      opacity: 1,
    };
  }
  return {
    color: '#ea580c',
    fillColor: '#fb923c',
    weight: 2.5,
    fillOpacity: 0.4,
    opacity: 0.95,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPopupContent(props: PermitProperties): string {
  const isConflict = props.status === 'conflict';
  const badge = isConflict
    ? '<span class="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded border border-red-200">CONFLICT</span>'
    : '<span class="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded border border-green-200">CLEARED</span>';

  const reasonHtml = props.reason
    ? `<div class="mt-2 pt-2 border-t border-gray-100">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Decision reason (otsuse põhjendus)</p>
        <p class="text-xs text-gray-600 leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">${escapeHtml(props.reason)}</p>
      </div>`
    : '';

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
        ${isConflict && props.overlapPercent ? `<p><strong>Overlap:</strong> ${props.overlapPercent}%${props.conflictZoneName ? ` — ${escapeHtml(props.conflictZoneName)}` : ''}</p>` : ''}
      </div>
      ${reasonHtml}
    </div>`;
}

interface PermitsLayerProps {
  data: PermitCollection;
}

export function PermitsLayer({ data }: PermitsLayerProps) {
  return (
    <GeoJSON
      data={data}
      style={(feature) =>
        getPermitStyle((feature as Feature<PolygonGeometry, PermitProperties>).properties.status)
      }
      onEachFeature={(feature, layer: Layer) => {
        const props = (feature as Feature<PolygonGeometry, PermitProperties>).properties;
        const isConflict = props.status === 'conflict';
        const baseStyle = getPermitStyle(props.status);

        layer.bindPopup(buildPopupContent(props), {
          className: 'rounded-xl border-0 shadow-xl',
          maxWidth: 340,
        });

        layer.on({
          mouseover: (e) => {
            const target = e.target;
            target.setStyle({
              ...baseStyle,
              fillOpacity: 0.8,
              weight: isConflict ? 4 : 3,
            });
          },
          mouseout: (e) => {
            e.target.setStyle(baseStyle);
          },
        });
      }}
    />
  );
}
