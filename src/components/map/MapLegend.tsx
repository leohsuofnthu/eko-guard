import {
  OTHER_WORK_CODE,
  WORK_CODE_MAP_COLORS,
  WORK_CODES,
  WORK_TYPE_LABELS,
  UNKNOWN_WORK_CODE_COLORS,
} from '../../config/fellingTypes';
import { HABITAT_LAYERS } from '../../config/habitatLayers';
import type { MapMode } from './MapContainer';

interface MapLegendProps {
  mode?: MapMode;
}

export function MapLegend({ mode = 'detail' }: MapLegendProps) {
  if (mode === 'overview') {
    return (
      <div className="absolute bottom-6 left-6 z-[400] w-64 rounded-xl border border-gray-200 bg-white/95 p-4 shadow-xl backdrop-blur-sm">
        <h4 className="mb-3 border-b border-gray-100 pb-2 text-sm font-bold text-gray-800">
          Pressure heat
        </h4>
        <div className="space-y-2.5 text-sm">
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 rounded-full bg-rose-700/80" />
            <span className="text-gray-600">High / conflicts</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 rounded-full bg-orange-600/80" />
            <span className="text-gray-600">Elevated harm</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 rounded-full bg-amber-500/80" />
            <span className="text-gray-600">Medium</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 rounded-full bg-emerald-500/80" />
            <span className="text-gray-600">Lower pressure</span>
          </div>
          <p className="pt-1 text-[10px] leading-relaxed text-gray-500">
            Dot size = nearby permit count. Click a dot for the list, then a
            permit for polygon detail.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute bottom-6 left-6 z-[400] max-h-[min(70vh,520px)] w-72 overflow-y-auto rounded-xl border border-gray-200 bg-white/95 p-5 shadow-xl backdrop-blur-sm">
      <h4 className="mb-3 border-b border-gray-100 pb-2 text-sm font-bold text-gray-800">
        Map Legend
      </h4>
      <div className="space-y-3 text-sm">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
          Protected habitats
        </p>
        {HABITAT_LAYERS.map((layer) => (
          <div key={layer.id} className="flex items-center gap-3">
            <div
              className="h-5 w-5 rounded-sm border-2"
              style={{
                borderColor: layer.style.color,
                backgroundColor: `${String(layer.style.fillColor)}66`,
              }}
            />
            <span className="text-gray-600">
              {layer.label} · {layer.short}
            </span>
          </div>
        ))}

        <p className="pt-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
          Permits by felling type
        </p>
        {WORK_CODES.map((code) => {
          const colors = WORK_CODE_MAP_COLORS[code];
          return (
            <div key={code} className="flex items-center gap-3">
              <div
                className="h-5 w-5 rounded-sm border-2"
                style={{
                  borderColor: colors.stroke,
                  backgroundColor: `${colors.fill}66`,
                }}
              />
              <span className="text-gray-600">
                <span className="font-medium text-gray-700">{code}</span> ·{' '}
                {WORK_TYPE_LABELS[code].split(' (')[0]}
              </span>
            </div>
          );
        })}
        <div className="flex items-center gap-3">
          <div
            className="h-5 w-5 rounded-sm border-2"
            style={{
              borderColor: UNKNOWN_WORK_CODE_COLORS.stroke,
              backgroundColor: `${UNKNOWN_WORK_CODE_COLORS.fill}66`,
            }}
          />
          <span className="text-gray-600">{OTHER_WORK_CODE} · unknown type</span>
        </div>

        <p className="pt-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
          Conflict indicator
        </p>
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-[3px] border-red-600 bg-red-500/50" />
          <span className="font-semibold text-red-600">
            Red outline = spatial conflict
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded-sm border-[3px] border-yellow-300 bg-red-500/50" />
          <span className="text-gray-600">Yellow outline = selected permit</span>
        </div>
      </div>
    </div>
  );
}
