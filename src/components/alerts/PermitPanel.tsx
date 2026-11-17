import { ArrowLeft } from 'lucide-react';

import { MAX_RADIUS_KM, WINDOW_YEAR_OPTIONS, type ImpactSettings } from '../../config/accumulatedImpact';
import { WORK_TYPE_LABELS } from '../../config/fellingTypes';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { NordicForest } from '../brand/NordicForest';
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
  const { focus, assessment, triage } = analysis;
  if (!focus) return null;
  const p = focus.properties;
  const felling = WORK_TYPE_LABELS[p.workCode as keyof typeof WORK_TYPE_LABELS]?.split(' (')[0];
  const fill = ((settings.radiusKm - 0.5) / (MAX_RADIUS_KM - 0.5)) * 100;

  return (
    <div key={p.id} className="panel-in relative z-10 flex h-[52%] min-h-0 w-full shrink-0 flex-col overflow-hidden border-t border-fog-200 bg-white/85 shadow-float backdrop-blur-md lg:h-full lg:w-[304px] lg:border-l lg:border-t-0">
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <div className="border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-4 pb-3.5 pt-3">
        <button
          type="button"
          onClick={onBack}
          className="group mb-2 inline-flex items-center gap-1 rounded-md py-0.5 text-caption font-semibold text-brand-700 transition-colors hover:text-brand-900"
        >
          <ArrowLeft className="h-3 w-3 transition-transform duration-300 group-hover:-translate-x-0.5" />
          All alerts
        </button>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-title font-medium leading-tight text-fog-900">Permit {p.id}</h3>
          <span className="shrink-0 rounded-full bg-fog-100 px-2 py-0.5 text-caption font-semibold tabular-nums text-fog-600">{p.area}</span>
        </div>
        <p className="mt-0.5 text-small text-fog-500">
          {[felling ?? p.type, p.volumeM3 != null ? `${p.volumeM3} m³` : null, p.approvedAt && `approved ${p.approvedAt}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {assessment?.daysLeftToDispute != null && assessment.daysLeftToDispute > 0 ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#fdf3e0] px-2.5 py-1 text-caption font-semibold text-[#80540a]">
            <span className="relative flex h-2 w-2">
              <span className="status-ping absolute inline-flex h-full w-full rounded-full bg-sun" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sun" />
            </span>
            {assessment.daysLeftToDispute} days left to challenge
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4 border-b border-fog-200 bg-white px-4 py-3 text-caption text-fog-600 shadow-[0_8px_16px_-14px_rgb(10_51_41/0.5)]">
        <label className="block">
          <span className="flex items-baseline justify-between">
            Radius <span className="font-display text-heading font-medium text-fog-900">{settings.radiusKm} km</span>
          </span>
          <input
            type="range"
            min={0.5}
            max={MAX_RADIUS_KM}
            step={0.5}
            value={settings.radiusKm}
            onChange={(e) => onSettingsChange({ ...settings, radiusKm: Number(e.target.value) })}
            className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full accent-brand-600"
            style={{ background: `linear-gradient(90deg, var(--color-brand-500) ${fill}%, var(--color-fog-200) ${fill}%)` }}
          />
        </label>
        <label className="block">
          Look back
          <select
            value={settings.windowYears}
            onChange={(e) => onSettingsChange({ ...settings, windowYears: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-fog-300 bg-white px-2 py-1 text-small font-medium text-fog-800 transition-colors hover:border-fog-400"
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
          triage={triage}
          settings={settings}
          layers={{ on: analysis.layers, set: analysis.setLayer }}
          around={analysis.around}
          spotlight={analysis.spotlight}
          onSpotlight={analysis.setSpotlight}
        />
      </div>
      </div>
    </div>
  );
}
