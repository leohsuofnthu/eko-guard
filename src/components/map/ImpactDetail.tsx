import { ChevronRight, Loader2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { PRESSURE_SOURCES, type ImpactSettings, type Tier } from '../../config/accumulatedImpact';
import type { Assessment } from '../../services/accumulatedImpact';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { TreeCoverState } from '../../services/treeCover';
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
    <div className={`flex-1 rounded-md border px-2.5 py-2 ${style ?? TIER_STYLE[tier]}`}>
      <p className="text-[10px] font-medium uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-base font-bold leading-tight">{text ?? TIER_LABEL[tier]}</p>
      {note ? <p className="mt-1 text-[10px] leading-snug opacity-80">{note}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-gray-100 px-3 py-3">
      <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">{title}</h4>
      {children}
    </section>
  );
}

/** A collapsed section that still reads as clickable: arrow, bold title, and what is inside. */
function Disclosure({ title, hint, onOpen, children }: { title: string; hint: string; onOpen?: () => void; children: ReactNode }) {
  return (
    <details
      className="group border-t border-gray-100"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) onOpen?.();
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-3 hover:bg-gray-50">
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-90" />
        <span className="min-w-0">
          <span className="block text-[12px] font-bold text-gray-800">{title}</span>
          <span className="block text-[10px] text-gray-500">{hint}</span>
        </span>
      </summary>
      <div className="px-3 pb-3 pl-9">{children}</div>
    </details>
  );
}

function DecisionReason({ permitId }: { permitId: string }) {
  const [state, setState] = useState<'idle' | 'loading' | { text: string | null }>('idle');
  return (
    <Disclosure
      title="Why the Board approved it"
      hint="The reason published with this notice"
      onOpen={() => {
        if (state === 'idle') {
          setState('loading');
          void fetchPermitDecisionReason(permitId).then((text) => setState({ text: text ?? null }));
        }
      }}
    >
      <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-gray-600">
        {state === 'idle' || state === 'loading' ? 'Loading…' : (state.text ?? 'No reason published for this notice.')}
      </p>
    </Disclosure>
  );
}

interface Props {
  permitId: string;
  /** null while the surrounding layers are still loading */
  assessment: Assessment | null;
  settings: ImpactSettings;
  treeCover: {
    state: TreeCoverState;
    analyze: () => void;
    show: boolean;
    onShowChange: (show: boolean) => void;
  };
}

/** Body of the permit side panel: verdict first, then the satellite check, evidence, and the fine print. */
export function ImpactDetail({ permitId, assessment, settings, treeCover }: Props) {
  return (
    <div className="text-gray-800">
      {!assessment ? (
        <div className="flex items-center gap-2 px-3 py-4 text-xs text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Checking what else is nearby…
        </div>
      ) : (
        <div className="space-y-2.5 px-3 py-3">
          <div className="flex gap-2">
            <Chip
              label="Pressure around"
              tier={assessment.pressure}
              text={PRESSURE_LABEL[assessment.pressure]}
              style={assessment.pressure === 'low' ? TIER_STYLE.none : undefined}
              note={
                assessment.pressurePercentile == null
                  ? undefined
                  : assessment.pressureBasis === 'notices+satellite'
                    ? `Busier than ${assessment.pressurePercentile}% of Estonian forest (notices ${assessment.noticePercentile}%, satellite ${assessment.satellite?.openPercentile}%)`
                    : `Busier than ${assessment.pressurePercentile}% of Estonian forest, from notices only`
              }
            />
            <Chip label="Sensitivity" tier={assessment.sensitivity} />
          </div>
          <p className="rounded-md bg-gray-50 px-2.5 py-2 text-xs font-medium leading-snug">{assessment.action}</p>
        </div>
      )}

      <Section title="Satellite check">
        <TreeCoverPanel
          state={treeCover.state}
          onAnalyze={treeCover.analyze}
          radiusKm={settings.radiusKm}
          show={treeCover.show}
          onShowChange={treeCover.onShowChange}
        />
      </Section>

      {assessment ? (
        <Section title={`Evidence within ${settings.radiusKm} km`}>
          <ul className="space-y-1.5 text-[11px] text-gray-700">
            {assessment.sensitivityReasons.map((r) => (
              <li key={r} className="flex gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-800" />
                {r}
              </li>
            ))}
            {assessment.facts.map((f) => (
              <li key={f.source} className="flex gap-1.5" title={PRESSURE_SOURCES.find((s) => s.id === f.source)?.provenance}>
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: COLOR[f.source] }} />
                {f.text}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-gray-400">Hover a line for where the data comes from. Dots on the map match these colours.</p>
        </Section>
      ) : null}

      <DecisionReason permitId={permitId} />

      {assessment ? (
        <Disclosure title="What this screen cannot see" hint={`${assessment.gaps.length} blind spots`}>
          <ul className="list-disc space-y-1 pl-4 text-[11px] leading-snug text-gray-600">
            {assessment.gaps.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </Disclosure>
      ) : null}

      <p className="border-t border-gray-100 px-3 py-3 text-[10px] leading-snug text-gray-400">
        Screening aid, not a legal finding. Tiers use uncalibrated rules (see README).
      </p>
    </div>
  );
}
