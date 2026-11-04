import { Loader2 } from 'lucide-react';
import { useState } from 'react';

import {
  MAX_RADIUS_KM,
  PRESSURE_SOURCES,
  WINDOW_YEAR_OPTIONS,
  type ImpactSettings,
  type Tier,
} from '../../config/accumulatedImpact';
import { WORK_TYPE_LABELS } from '../../config/fellingTypes';
import type { Assessment } from '../../services/accumulatedImpact';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { TreeCoverState } from '../../services/treeCover';
import type { PermitFeature } from '../../types';
import { TreeCoverPanel } from './TreeCoverPanel';

const TIER_STYLE: Record<Tier | 'none', string> = {
  high: 'bg-red-100 text-red-700 border-red-200',
  medium: 'bg-amber-100 text-amber-800 border-amber-200',
  low: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  none: 'bg-gray-100 text-gray-600 border-gray-200',
};

const TIER_LABEL: Record<Tier | 'none', string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'None on record',
};

const COLOR = Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color]));

/** Pressure is relative to Estonian forest, so "low" would wrongly suggest little cutting. */
const PRESSURE_LABEL: Record<Tier, string> = {
  high: 'Highest',
  medium: 'Above typical',
  low: 'Typical',
};

function Chip({
  label,
  tier,
  text,
  style,
  note,
}: {
  label: string;
  tier: Tier | 'none';
  text?: string;
  style?: string;
  note?: string;
}) {
  return (
    <div className={`flex-1 rounded-md border px-2 py-1.5 ${style ?? TIER_STYLE[tier]}`}>
      <p className="text-[10px] font-medium uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-sm font-bold">{text ?? TIER_LABEL[tier]}</p>
      {note ? <p className="mt-0.5 text-[10px] leading-tight opacity-80">{note}</p> : null}
    </div>
  );
}

function DecisionReason({ permitId }: { permitId: string }) {
  const [state, setState] = useState<'idle' | 'loading' | { text: string | null }>('idle');
  return (
    <details
      className="border-t border-gray-100 pt-2"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open && state === 'idle') {
          setState('loading');
          void fetchPermitDecisionReason(permitId).then((text) => setState({ text: text ?? null }));
        }
      }}
    >
      <summary className="cursor-pointer text-[11px] font-semibold text-gray-600">
        The Board’s reason for approving
      </summary>
      <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-gray-600">
        {state === 'idle' || state === 'loading'
          ? 'Loading…'
          : (state.text ?? 'No reason published for this notice.')}
      </p>
    </details>
  );
}

interface Props {
  focus: PermitFeature;
  /** null while the surrounding layers are still loading */
  assessment: Assessment | null;
  settings: ImpactSettings;
  onSettingsChange: (next: ImpactSettings) => void;
  treeCover: {
    state: TreeCoverState;
    analyze: () => void;
    show: boolean;
    onShowChange: (show: boolean) => void;
  };
}

export function ImpactDetail({ focus, assessment, settings, onSettingsChange, treeCover }: Props) {
  const p = focus.properties;
  const felling = WORK_TYPE_LABELS[p.workCode as keyof typeof WORK_TYPE_LABELS]?.split(' (')[0];

  return (
    <div className="w-[280px] space-y-2.5 text-gray-800">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <strong className="text-sm">Permit {p.id}</strong>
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

      {!assessment ? (
        <div className="flex items-center gap-2 py-3 text-xs text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Checking what else is nearby…
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <Chip
              label="Pressure around"
              tier={assessment.pressure}
              text={PRESSURE_LABEL[assessment.pressure]}
              style={assessment.pressure === 'low' ? TIER_STYLE.none : undefined}
              note={
                assessment.pressurePercentile != null
                  ? `Busier than ${assessment.pressurePercentile}% of Estonian forest`
                  : undefined
              }
            />
            <Chip label="Sensitivity" tier={assessment.sensitivity} />
          </div>

          <p className="rounded-md bg-gray-50 px-2 py-1.5 text-xs font-medium leading-snug">
            {assessment.action}
          </p>

          <ul className="space-y-1 text-[11px] text-gray-700">
            {assessment.sensitivityReasons.map((r) => (
              <li key={r} className="flex gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-800" />
                {r}
              </li>
            ))}
            {assessment.facts.map((f) => (
              <li
                key={f.source}
                className="flex gap-1.5"
                title={PRESSURE_SOURCES.find((s) => s.id === f.source)?.provenance}
              >
                <span
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: COLOR[f.source] }}
                />
                {f.text}
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-gray-400">Hover a line for where the data comes from.</p>

          <div className="rounded-md border border-dashed border-gray-300 px-2 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              What this screen cannot see
            </p>
            <ul className="mt-0.5 list-disc space-y-0.5 pl-3.5 text-[10px] leading-snug text-gray-500">
              {assessment.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-2 text-[11px] text-gray-600">
            <label className="block">
              Radius: <span className="font-semibold">{settings.radiusKm} km</span>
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
        </>
      )}

      <TreeCoverPanel
        state={treeCover.state}
        onAnalyze={treeCover.analyze}
        radiusKm={settings.radiusKm}
        show={treeCover.show}
        onShowChange={treeCover.onShowChange}
      />

      <DecisionReason permitId={p.id} />
      <p className="text-[10px] leading-snug text-gray-400">
        Screening aid, not a legal finding. Tiers use uncalibrated rules (see README).
      </p>
    </div>
  );
}
