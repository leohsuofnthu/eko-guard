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
      <div className="absolute bottom-3 left-3 z-[400] w-44 rounded-lg border border-gray-200 bg-white/95 px-2.5 py-2 shadow-md backdrop-blur-sm">
        <h4 className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-500">
          Pressure heat
        </h4>
        <div className="space-y-1 text-[11px] text-gray-600">
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-rose-700/80" />
            High / conflicts
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-orange-600/80" />
            Elevated
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
            Medium
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
            Lower
          </div>
        </div>
      </div>
    );
  }

  return (
    <details className="absolute bottom-3 left-3 z-[400] max-h-[min(50vh,360px)] w-52 overflow-y-auto rounded-lg border border-gray-200 bg-white/95 px-2.5 py-2 shadow-md backdrop-blur-sm">
      <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-wide text-gray-500">
        Legend
      </summary>
      <div className="mt-1.5 space-y-1 text-[10px] text-gray-600">
        <p className="pt-0.5 font-semibold text-gray-400">Habitats</p>
        {HABITAT_LAYERS.map((layer) => (
          <div key={layer.id} className="flex items-center gap-1.5">
            <div
              className="h-2.5 w-2.5 shrink-0 rounded-sm border"
              style={{
                borderColor: layer.style.color,
                backgroundColor: `${String(layer.style.fillColor)}66`,
              }}
            />
            <span>
              {layer.short} · {layer.label}
            </span>
          </div>
        ))}
        <p className="pt-1 font-semibold text-gray-400">Permits</p>
        {WORK_CODES.map((code) => {
          const colors = WORK_CODE_MAP_COLORS[code];
          return (
            <div key={code} className="flex items-center gap-1.5">
              <div
                className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                style={{
                  borderColor: colors.stroke,
                  backgroundColor: `${colors.fill}66`,
                }}
              />
              <span>
                {code} · {WORK_TYPE_LABELS[code].split(' (')[0]}
              </span>
            </div>
          );
        })}
        <div className="flex items-center gap-1.5">
          <div
            className="h-2.5 w-2.5 shrink-0 rounded-sm border"
            style={{
              borderColor: UNKNOWN_WORK_CODE_COLORS.stroke,
              backgroundColor: `${UNKNOWN_WORK_CODE_COLORS.fill}66`,
            }}
          />
          <span>{OTHER_WORK_CODE}</span>
        </div>
        <p className="pt-1 font-semibold text-gray-400">Focus</p>
        <div className="flex items-center gap-1.5">
          <div className="h-2.5 w-2.5 rounded-sm border-2 border-yellow-400 bg-red-500/40" />
          Yellow = selected
        </div>
      </div>
    </details>
  );
}
