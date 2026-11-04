import { ArrowLeft } from 'lucide-react';

import { MAX_RADIUS_KM, WINDOW_YEAR_OPTIONS, type ImpactSettings } from '../../config/accumulatedImpact';
import { WORK_TYPE_LABELS } from '../../config/fellingTypes';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { ImpactDetail } from '../map/ImpactDetail';

interface Props {
  analysis: FocusAnalysis;
  settings: ImpactSettings;
  onSettingsChange: (next: ImpactSettings) => void;
  onBack: () => void;
}

/**
 * Right-hand panel for the selected permit. It sits beside the map, never over it, so the whole radius stays in view,
 * and the radius and look-back controls stay pinned at the top instead of hiding below a popup's fold.
 */
export function PermitPanel({ analysis, settings, onSettingsChange, onBack }: Props) {
  const { focus, assessment, tree, showTrees, setShowTrees } = analysis;
  if (!focus) return null;
  const p = focus.properties;
  const felling = WORK_TYPE_LABELS[p.workCode as keyof typeof WORK_TYPE_LABELS]?.split(' (')[0];

  return (
    <div className="z-10 flex h-full w-[340px] shrink-0 flex-col border-l border-gray-200 bg-white">
      <div className="border-b border-gray-100 bg-gray-50 px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          All alerts
        </button>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900">Permit {p.id}</h3>
          <span className="text-xs tabular-nums text-gray-500">{p.area}</span>
        </div>
        <p className="text-[11px] text-gray-500">
          {[felling ?? p.type, p.volumeM3 != null ? `${p.volumeM3} m³` : null, p.approvedAt && `approved ${p.approvedAt}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {assessment?.daysLeftToDispute != null && assessment.daysLeftToDispute > 0 ? (
          <p className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
            {assessment.daysLeftToDispute} days left to challenge
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-gray-200 bg-white px-3 py-2.5 text-[11px] text-gray-600 shadow-sm">
        <label className="block">
          Radius: <span className="font-semibold text-gray-900">{settings.radiusKm} km</span>
          <input
            type="range"
            min={0.5}
            max={MAX_RADIUS_KM}
            step={0.5}
            value={settings.radiusKm}
            onChange={(e) => onSettingsChange({ ...settings, radiusKm: Number(e.target.value) })}
            className="mt-1 w-full accent-brand-600"
          />
        </label>
        <label className="block">
          Look back
          <select
            value={settings.windowYears}
            onChange={(e) => onSettingsChange({ ...settings, windowYears: Number(e.target.value) })}
            className="mt-1 w-full rounded border border-gray-300 bg-white px-1 py-0.5"
          >
            {WINDOW_YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y} {y === 1 ? 'year' : 'years'}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
        <ImpactDetail
          permitId={p.id}
          assessment={assessment}
          settings={settings}
          treeCover={{ state: tree.state, analyze: tree.analyze, show: showTrees, onShowChange: setShowTrees }}
        />
      </div>
    </div>
  );
}
