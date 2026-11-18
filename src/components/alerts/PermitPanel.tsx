import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';

import { FETCH_RADII_KM, WINDOW_YEAR_OPTIONS, type ImpactSettings } from '../../config/accumulatedImpact';
import { WORK_TYPE_LABELS } from '../../config/fellingTypes';
import { HABITAT_LAYER_BY_ID } from '../../config/habitatLayers';
import type { FocusAnalysis } from '../../hooks/useFocusAnalysis';
import { NordicForest } from '../brand/NordicForest';
import { ImpactDetail } from '../map/ImpactDetail';
import { Hint, SheetHandle } from '../ui/Section';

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
  const [tall, setTall] = useState(false);
  if (!focus) return null;
  const p = focus.properties;
  const felling = WORK_TYPE_LABELS[p.workCode as keyof typeof WORK_TYPE_LABELS]?.split(' (')[0];

  return (
    <div key={p.id} className={`panel-in relative z-10 flex ${tall ? 'h-[88%]' : 'h-[52%]'} min-h-0 transition-[height] duration-300 w-full shrink-0 flex-col overflow-hidden border-t border-fog-200 bg-white/85 shadow-float backdrop-blur-md lg:h-full lg:w-[304px] lg:border-l lg:border-t-0`}>
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />
      <SheetHandle tall={tall} onToggle={() => setTall((t) => !t)} />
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
            <Hint label="the deadline">An estimate: 30 days from approval to challenge the notice. It says how much time is left, not how risky the permit is.</Hint>
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4 border-b border-fog-200 bg-white px-4 py-3 text-caption text-fog-600 shadow-[0_8px_16px_-14px_rgb(10_51_41/0.5)]">
        <div className="block">
          <span className="block">Radius</span>
          {/* Three buttons instead of a slider: easy to hit on a phone, and the distances the comparison data uses. */}
          <div role="radiogroup" aria-label="Radius" className="mt-1 flex rounded-lg bg-fog-100 p-0.5">
            {FETCH_RADII_KM.map((km) => (
              <button
                key={km}
                type="button"
                role="radio"
                aria-checked={settings.radiusKm === km}
                onClick={() => onSettingsChange({ ...settings, radiusKm: km })}
                className={`flex-1 rounded-md py-1 text-small font-semibold transition-all ${
                  settings.radiusKm === km ? 'bg-white text-fog-900 shadow-sm' : 'text-fog-500 hover:text-fog-800'
                }`}
              >
                {km} km
              </button>
            ))}
          </div>
        </div>
        <div className="block">
          <span className="flex items-center">
            Look back
            <Hint label="look back">How many years of nearby notices to count. The counts below change; Pressure compares with other notices over the same years, so it can stay the same. Notices are public from 2018.</Hint>
          </span>
          <select
            aria-label="Look back"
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
        </div>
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
          protectedAreas={analysis.overlapZones?.map((z) => `${z.properties.name} (${(HABITAT_LAYER_BY_ID[z.properties.layerId]?.label ?? '').toLowerCase()})`) ?? null}
        />
      </div>
      </div>
    </div>
  );
}
