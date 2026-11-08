import { ChevronRight, Loader2 } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';

import { CONTEXT_FACT_META, PRESSURE_SOURCES, type ImpactSettings, type Tier } from '../../config/accumulatedImpact';
import type { Assessment } from '../../services/accumulatedImpact';
import type { Triage } from '../../services/triageRank';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import type { TreeCoverState } from '../../services/treeCover';
import { CountUp } from '../ui/CountUp';
import { TreeCoverPanel } from './TreeCoverPanel';

const TIER_STYLE: Record<Tier | 'none', string> = {
  high: 'bg-[#fdece8] text-[#9c2d17] border-[#f4c7bb]',
  medium: 'bg-[#fdf3e0] text-[#80540a] border-[#f1d9a4]',
  low: 'bg-brand-50 text-brand-800 border-brand-200',
  none: 'bg-fog-100 text-fog-600 border-fog-200',
};

const TIER_LABEL: Record<Tier | 'none', string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'None on record',
};

const COLOR: Record<string, string> = {
  ...Object.fromEntries(PRESSURE_SOURCES.map((s) => [s.id, s.color])),
  ...Object.fromEntries(Object.entries(CONTEXT_FACT_META).map(([id, m]) => [id, m.color])),
};

const provenanceFor = (source: string): string | undefined =>
  PRESSURE_SOURCES.find((s) => s.id === source)?.provenance ?? (CONTEXT_FACT_META as Record<string, { provenance: string }>)[source]?.provenance;

/** Pressure is relative to Estonian forest, so "low" would wrongly suggest little cutting. */
const PRESSURE_LABEL: Record<Tier, string> = {
  high: 'Highest',
  medium: 'Above typical',
  low: 'Typical',
};

const step = (i: number) => ({ '--i': i }) as CSSProperties;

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
  note?: ReactNode;
}) {
  return (
    <div className={`flex-1 rounded-xl border px-3 py-2.5 ${style ?? TIER_STYLE[tier]}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">{label}</p>
      <p className="mt-0.5 font-display text-[22px] font-medium leading-tight tracking-tight">{text ?? TIER_LABEL[tier]}</p>
      {note ? <p className="mt-1.5 text-[10.5px] leading-snug opacity-80">{note}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-fog-200/70 px-4 py-3.5">
      <h4 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-fog-500">{title}</h4>
      {children}
    </section>
  );
}

/** A collapsed section that still reads as clickable: arrow, bold title, and what is inside. */
function Disclosure({ title, hint, onOpen, children }: { title: string; hint: string; onOpen?: () => void; children: ReactNode }) {
  return (
    <details
      className="group border-t border-fog-200/70"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) onOpen?.();
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3.5 transition-colors hover:bg-fog-100/70">
        <ChevronRight className="h-4 w-4 shrink-0 text-fog-400 transition-transform duration-300 group-open:rotate-90" />
        <span className="min-w-0">
          <span className="block text-[12.5px] font-semibold text-fog-800">{title}</span>
          <span className="block text-[10.5px] text-fog-500">{hint}</span>
        </span>
      </summary>
      <div className="px-4 pb-4 pl-[42px]">{children}</div>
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
      <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-[11.5px] leading-relaxed text-fog-600">
        {state === 'idle' || state === 'loading' ? 'Loading…' : (state.text ?? 'No reason published for this notice.')}
      </p>
    </Disclosure>
  );
}

/** The look-first rank and what it is made of: the same rank the MCP's rank_notices list uses. */
function TriageCard({ triage }: { triage: Triage }) {
  return (
    <Section title="Look-first rank">
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[26px] font-medium leading-none tracking-tight text-fog-900">{triage.rank.toFixed(1)}</span>
        <span className="text-[11px] text-fog-500">points. Higher means look at it sooner.</span>
      </div>
      {triage.parts.length ? (
        <ul className="mt-2.5 space-y-1.5 text-[11.5px] leading-snug text-fog-700">
          {triage.parts.map((p) => (
            <li key={p.key} className="flex gap-2">
              <span className="w-9 shrink-0 text-right font-medium tabular-nums text-fog-900">+{p.points.toFixed(1)}</span>
              <span>
                <span className="font-medium text-fog-800">{p.label}.</span> {p.why}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[11.5px] text-fog-600">Nothing here adds points.</p>
      )}
      {triage.notMeasured.length ? (
        <p className="mt-2 rounded-lg bg-[#fdf3e0] px-2.5 py-1.5 text-[11px] leading-snug text-[#80540a]">
          Not measured (could not be read): {triage.notMeasured.join(', ')}. The rank may be too low.
        </p>
      ) : null}
      <p className="mt-2.5 text-[10.5px] leading-snug text-fog-400">
        A way to order a work list. It is not a measure of risk and not a finding that a permit is unlawful. Point values are first guesses. Worked out live from what is loaded on this screen, so the stored list in the MCP can differ slightly.
      </p>
    </Section>
  );
}

interface Props {
  permitId: string;
  /** null while the surrounding layers are still loading */
  assessment: Assessment | null;
  triage?: Triage | null;
  settings: ImpactSettings;
  treeCover: {
    state: TreeCoverState;
    analyze: () => void;
  };
}

/** Body of the permit side panel: verdict first, then the satellite check, evidence, and the fine print. */
export function ImpactDetail({ permitId, assessment, triage, settings, treeCover }: Props) {
  const pct = (n: number | null | undefined) => (n == null ? null : <CountUp value={n} />);
  return (
    <div className="text-fog-800">
      {!assessment ? (
        <div className="flex items-center gap-2 px-4 py-5 text-xs text-fog-500">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Checking what else is nearby…
        </div>
      ) : (
        <div className="rise space-y-3 px-4 py-4" style={step(0)}>
          <div className="flex gap-2.5">
            <Chip
              label="Pressure around"
              tier={assessment.pressure}
              text={PRESSURE_LABEL[assessment.pressure]}
              style={assessment.pressure === 'low' ? TIER_STYLE.none : undefined}
              note={
                assessment.pressurePercentile == null ? undefined : assessment.pressureBasis === 'notices+satellite' ? (
                  <>
                    Busier than {pct(assessment.pressurePercentile)}% of sampled felling notices (nearby activity {pct(assessment.noticePercentile)}%,
                    satellite {pct(assessment.satellite?.openPercentile)}%)
                  </>
                ) : (
                  <>Busier than {pct(assessment.pressurePercentile)}% of sampled felling notices, from records only</>
                )
              }
            />
            <Chip label="Sensitivity" tier={assessment.sensitivity} />
          </div>
          <p className="rounded-xl bg-fog-100 px-3 py-2.5 text-[12.5px] font-medium leading-snug text-fog-800">{assessment.action}</p>
        </div>
      )}

      {triage ? (
        <div className="rise" style={step(1)}>
          <TriageCard triage={triage} />
        </div>
      ) : null}

      <div className="rise" style={step(1)}>
        <Section title="Satellite check">
          <TreeCoverPanel state={treeCover.state} onAnalyze={treeCover.analyze} radiusKm={settings.radiusKm} />
        </Section>
      </div>

      {assessment ? (
        <div className="rise" style={step(2)}>
          <Section title={`Evidence within ${settings.radiusKm} km`}>
            <ul className="space-y-2 text-[11.5px] leading-snug text-fog-700">
              {assessment.sensitivityReasons.map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-fog-800" />
                  {r}
                </li>
              ))}
              {assessment.facts.map((f) => (
                <li key={f.text} className="flex gap-2" title={provenanceFor(f.source)}>
                  <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: COLOR[f.source] }} />
                  {f.text}
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-[10.5px] text-fog-400">Hover a line for where the data comes from. Dots on the map match these colours.</p>
          </Section>
        </div>
      ) : null}

      <div className="rise" style={step(3)}>
        <DecisionReason permitId={permitId} />
        {assessment ? (
          <Disclosure title="What this screen cannot see" hint={`${assessment.gaps.length} blind spots`}>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] leading-snug text-fog-600">
              {assessment.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </Disclosure>
        ) : null}
      </div>

      <p className="border-t border-fog-200/70 px-4 py-4 text-[10.5px] leading-snug text-fog-400">
        Screening aid, not a legal finding. Tiers use uncalibrated rules (see README).
      </p>
    </div>
  );
}
