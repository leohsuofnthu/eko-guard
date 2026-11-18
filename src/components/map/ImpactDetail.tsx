import { Loader2 } from 'lucide-react';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { CONTEXT_FACT_META, PRESSURE_SOURCES, type ImpactSettings, type Tier } from '../../config/accumulatedImpact';
import { OVERLAYS, REASON_LAYER, type OverlayKey, type OverlayToggles } from '../../config/basemaps';
import type { Assessment } from '../../services/accumulatedImpact';
import type { AroundRow } from '../../services/aroundPermit';
import type { Triage } from '../../services/triageRank';
import { fetchPermitDecisionReason } from '../../services/spatialEngine';
import { CountUp } from '../ui/CountUp';
import { Hint, InfoToggle, SeeMore, Section } from '../ui/Section';

/** Tier colour as a small dot: the signal colours mean something, so they stay small and the text stays dark. */
const TIER_DOT: Record<Tier | 'none', string> = {
  high: 'bg-ember',
  medium: 'bg-sun',
  low: 'bg-sage',
  none: 'bg-fog-300',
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

/** One tier in the summary row: label, dot and value, and an optional one-line note. */
function TierCell({ label, tier, text, note, hint }: { label: string; tier: Tier | 'none'; text?: string; note?: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 px-3 py-2.5">
      <p className="eyebrow flex items-center text-fog-500">
        {label}
        {hint ? <Hint label={label.toLowerCase()}>{hint}</Hint> : null}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-body font-semibold text-fog-900">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${TIER_DOT[tier]}`} />
        {text ?? TIER_LABEL[tier]}
      </p>
      {note ? <p className="mt-0.5 text-caption text-fog-500">{note}</p> : null}
    </div>
  );
}

/**
 * What a person can do about a notice, with the deadline. General steps only, deliberately not legal advice: the
 * deadline is an estimate (30 days from approval) and the exact route depends on the case.
 */
function ChallengeGuide({ daysLeft }: { daysLeft: number | null }) {
  const open = daysLeft != null && daysLeft > 0;
  return (
    <Section
      id="challenge"
      title="How to challenge it"
      summary={open ? `About ${daysLeft} days left (an estimate)` : 'The usual 30-day window has probably closed'}
    >
      <ol className="list-decimal space-y-1.5 pl-4 text-small text-fog-700">
        <li>Read the decision and the Board's reason (below), and check what the notice allows.</li>
        <li>If you can, visit the site and note what you see: dates, photos, birds or nests, old trees.</li>
        <li>
          {open ? <>Within the deadline, about {daysLeft} days from now, </> : <>Within 30 days of approval, </>}a decision can
          usually be challenged with the Environmental Board (Keskkonnaamet) or taken to the administrative court.
        </li>
        <li>A forest NGO can help with the wording and with what counts as evidence.</li>
      </ol>
      <p className="mt-2 text-caption text-fog-500">
        Not legal advice. The deadline here is estimated as 30 days from approval; check the exact date in the decision.{' '}
        <a href="https://www.keskkonnaamet.ee" target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:text-brand-900">
          Keskkonnaamet
        </a>
      </p>
    </Section>
  );
}

function DecisionReason({ permitId }: { permitId: string }) {
  const [state, setState] = useState<'loading' | { text: string | null }>('loading');
  const started = useRef(false);
  return (
    <Section
      id="decision"
      title="Why the Board approved it"
      summary="The reason published with this notice"
      onOpen={() => {
        if (started.current) return;
        started.current = true;
        void fetchPermitDecisionReason(permitId).then((text) => setState({ text: text ?? null }));
      }}
    >
      <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-small text-fog-600">
        {state === 'loading' ? 'Loading…' : (state.text ?? 'No reason published for this notice.')}
      </p>
    </Section>
  );
}

const Dot = ({ color }: { color: string }) => <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />;

/** The look-first rank and what it is made of: the same rank the MCP's rank_notices list uses. */
const LAYER_COLOR: Record<string, string> = Object.fromEntries(OVERLAYS.map((o) => [o.key, o.color]));

/** The map layers shown for the panel, so each rank reason can switch its own layer. */
export interface MapLayers {
  on: OverlayToggles;
  set: (key: OverlayKey, on: boolean) => void;
}

function RankSection({ triage, layers }: { triage: Triage; layers?: MapLayers }) {
  const top = triage.parts.slice(0, 2).map((p) => p.label).join(' · ');
  return (
    <Section
      id="rank"
      title="Look-first rank"
      summary={`${triage.rank.toFixed(1)} points${top ? ` · ${top}` : ''}`}
      defaultOpen
    >
      <div className="flex items-baseline gap-2">
        <span className="font-display text-display font-medium text-fog-900">{triage.rank.toFixed(1)}</span>
        <span className="text-caption text-fog-500">
          points. Higher means look at it sooner.
          <Hint label="the look-first rank">The order to read notices in, built from the reasons below. It is not a risk score and not a finding that the permit is unlawful.</Hint>
        </span>
      </div>
      {triage.parts.length ? (
        <SeeMore
          items={triage.parts}
          limit={3}
          className="mt-2.5 space-y-1.5 text-small text-fog-700"
          render={(p) => (
            <li key={p.key} className="flex gap-2">
              <span className="w-9 shrink-0 text-right font-semibold tabular-nums text-fog-900">+{p.points.toFixed(1)}</span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-fog-800">{p.label}.</span> {p.why}
              </span>
              {(() => {
                // A reason with a layer of its own: its colour dot, and a tap shows or hides it on the map.
                const key = REASON_LAYER[p.key];
                if (!key || !layers) return null;
                const on = layers.on[key];
                return (
                  <button
                    type="button"
                    onClick={() => layers.set(key, !on)}
                    aria-pressed={on}
                    title={on ? 'Shown on the map: tap to hide' : 'Tap to show on the map'}
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-fog-100"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border-2"
                      style={{ borderColor: LAYER_COLOR[key], background: on ? LAYER_COLOR[key] : 'transparent' }}
                    />
                  </button>
                );
              })()}
            </li>
          )}
        />
      ) : (
        <p className="mt-2 text-small text-fog-600">Nothing here adds points.</p>
      )}
      {triage.notMeasured.length ? (
        <p className="mt-2.5 rounded-lg bg-[#fdf3e0] px-2.5 py-1.5 text-caption text-[#80540a]">
          Not measured (could not be read): {triage.notMeasured.join(', ')}. The rank may be too low.
        </p>
      ) : null}
      {layers && triage.parts.some((p) => REASON_LAYER[p.key]) ? (
        <p className="mt-2 text-caption text-fog-500">Filled dots are drawn on the map in that colour. Tap a dot to show or hide it.</p>
      ) : null}
      <InfoToggle label="What the rank is, and is not">
        A way to order a work list. It is not a measure of risk and not a finding that a permit is unlawful. Point values
        are first guesses. Worked out live from what is loaded on this screen, so the stored list in the MCP can differ
        slightly.
      </InfoToggle>
    </Section>
  );
}

interface Props {
  permitId: string;
  /** null while the surrounding layers are still loading */
  assessment: Assessment | null;
  triage?: Triage | null;
  settings: ImpactSettings;
  layers?: MapLayers;
  around?: { rows: AroundRow[]; summary: string } | null;
  spotlight?: AroundRow | null;
  onSpotlight?: (row: AroundRow | null) => void;
  /** Names of the protected areas the permit overlaps; null while still being checked. */
  protectedAreas?: string[] | null;
  /** Follow buttons for those areas, shown under the answer. */
  follow?: ReactNode;
}

/**
 * Body of the permit side panel. The verdict and suggested step are always shown; everything else sits in folding
 * sections (rank and evidence open, the rest closed), and long lists show their first lines with "Show N more".
 */
export function ImpactDetail({ permitId, assessment, triage, settings, layers, around, spotlight, onSpotlight, protectedAreas, follow }: Props) {
  const pct = (n: number | null | undefined) => (n == null ? null : <CountUp value={n} />);
  const evidence = assessment
    ? [
        ...assessment.sensitivityReasons.map((text) => ({ text, color: 'var(--color-fog-800)', title: undefined as string | undefined })),
        ...assessment.facts.map((f) => ({ text: f.text, color: COLOR[f.source], title: provenanceFor(f.source) })),
      ]
    : [];
  return (
    <div className="text-fog-800">
      {!assessment ? (
        <div className="flex items-center gap-2 px-4 py-5 text-small text-fog-500">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Checking what else is nearby…
        </div>
      ) : (
        <div className="rise space-y-3 px-4 py-4" style={step(0)}>
          <div className="flex divide-x divide-fog-200 rounded-xl border border-fog-200 bg-white">
            <TierCell
              label="Pressure"
              tier={assessment.pressure === 'low' ? 'none' : assessment.pressure}
              text={PRESSURE_LABEL[assessment.pressure]}
              note={assessment.pressurePercentile == null ? undefined : <>Busier than {pct(assessment.pressurePercentile)}%</>}
              hint={<>How much of the forest around it already has felling notices, compared with other notices. It is about the surroundings, not this permit.</>}
            />
            <TierCell
              label="Sensitivity"
              tier={assessment.sensitivity}
              hint={<>What could be harmed here: protected areas, protected species and nesting birds on public record.</>}
            />
          </div>
          {protectedAreas ? (
            // Task 3 in the workshop: the answer first, in one line, before anything else.
            <p
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-body font-semibold ${
                protectedAreas.length ? 'border-[#f4c7bb] bg-[#fdece8] text-[#9c2d17]' : 'border-fog-200 bg-white text-fog-700'
              }`}
            >
              <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${protectedAreas.length ? 'bg-ember' : 'bg-sage'}`} />
              <span>
                {protectedAreas.length
                  ? `In a protected area: ${protectedAreas.slice(0, 2).join(', ')}${protectedAreas.length > 2 ? ` and ${protectedAreas.length - 2} more` : ''}`
                  : 'Not in a protected area'}
              </span>
            </p>
          ) : null}
          {follow}
          <div className="rounded-xl bg-fog-100 px-3 py-2.5">
            {around ? <p className="text-body font-medium text-fog-900">{around.summary}</p> : null}
            <p className={`${around ? 'mt-1 text-small text-fog-600' : 'text-body font-medium text-fog-800'}`}>{assessment.action}</p>
          </div>
        </div>
      )}

      {assessment ? (
        <div className="rise" style={step(1)}>
          <Section
            id="around"
            title={`Around this permit · ${settings.radiusKm} km`}
            summary={around?.rows.slice(0, 2).map((r) => `${r.value} ${r.label.split(' · ')[0]}`).join(' · ')}
            defaultOpen
          >
            {around && around.rows.length ? (
              <ul className="space-y-0.5">
                {around.rows.map((r) => {
                  const on = spotlight?.key === r.key;
                  const can = r.layer != null && onSpotlight != null;
                  return (
                    <li key={r.key}>
                      <button
                        type="button"
                        disabled={!can}
                        onClick={() => onSpotlight?.(on ? null : r)}
                        aria-pressed={on}
                        title={can ? (on ? 'Showing only this on the map: tap to show everything' : 'Show only this on the map') : undefined}
                        className={`flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-left transition-colors ${
                          on ? 'bg-fog-100 ring-1 ring-fog-300' : can ? 'hover:bg-fog-100/70' : 'cursor-default'
                        }`}
                      >
                        <span aria-hidden className="h-2.5 w-2.5 shrink-0 translate-y-[-1px] rounded-full" style={{ background: r.color }} />
                        <span className="w-14 shrink-0 text-right font-display text-heading font-medium tabular-nums text-fog-900">{r.value}</span>
                        <span className="min-w-0 text-small text-fog-700">{r.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-small text-fog-600">Nothing on record within {settings.radiusKm} km.</p>
            )}
            {spotlight ? (
              <button type="button" onClick={() => onSpotlight?.(null)} className="mt-2 text-small font-semibold text-brand-700 hover:text-brand-900">
                Show everything on the map
              </button>
            ) : around?.rows.some((r) => r.layer) ? (
              <p className="mt-2 text-caption text-fog-500">Tap a line to see only that on the map.</p>
            ) : null}
            <details className="group mt-2">
              <summary className="cursor-pointer list-none text-caption font-semibold text-fog-500 hover:text-fog-700">
                <span className="group-open:hidden">Details ▾</span>
                <span className="hidden group-open:inline">Details ▴</span>
              </summary>
              <ul className="mt-2 space-y-2 text-small text-fog-700">
                {evidence.map((e) => (
                  <li key={e.text} className="flex gap-2" title={e.title}>
                    <Dot color={e.color} />
                    {e.text}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-caption text-fog-400">Hover a line for where the data comes from.</p>
            </details>
          </Section>
        </div>
      ) : null}

      {triage ? (
        <div className="rise" style={step(2)}>
          <RankSection triage={triage} layers={layers} />
        </div>
      ) : null}

      <div className="rise" style={step(3)}>
        {assessment ? <ChallengeGuide daysLeft={assessment.daysLeftToDispute} /> : null}
        <DecisionReason key={permitId} permitId={permitId} />
        {assessment ? (
          <Section id="gaps" title="What this screen cannot see" summary={`${assessment.gaps.length} blind spots in the public data`}>
            <ul className="list-disc space-y-1 pl-4 text-small text-fog-600">
              {assessment.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>

      <p className="border-t border-fog-200/70 px-4 py-4 text-caption text-fog-400">
        Screening aid, not a legal finding. Tiers use uncalibrated rules (see README).
      </p>
    </div>
  );
}
