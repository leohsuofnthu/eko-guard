import { ChevronRight, Info, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';

import {
  ALL_WORK_CODE_FILTERS,
  OTHER_WORK_CODE,
  WORK_TYPE_LABELS,
  type WorkCodeFilterId,
} from '../../config/fellingTypes';
import { HABITAT_LAYERS } from '../../config/habitatLayers';
import type { HabitatLayerId } from '../../types';
import {
  NO_FILTER,
  daysLabel,
  filterFeed,
  groupByPlace,
  rankBand,
  reasonChips,
  type FeedFilter,
  type RankBand,
  type RankFeed,
  type RankGroup,
} from '../../services/rankFeed';

/** Groups drawn before "Show more": a few dozen cards stay quick to scroll and cheap to render. */
const PAGE = 40;

const BADGE: Record<RankBand, string> = {
  first: 'bg-ember text-white',
  next: 'bg-sun text-fog-900',
  later: 'bg-fog-200 text-fog-700',
};

function DaysChip({ days }: { days: number | null }) {
  const label = daysLabel(days);
  if (!label || days == null) return null;
  const tone =
    days <= 0 ? 'bg-fog-100 text-fog-500' : days <= 7 ? 'bg-[#fdece8] text-[#9c2d17]' : 'bg-[#fdf3e0] text-[#80540a]';
  return (
    <span
      title="Days left to challenge. An estimate: 30 days from approval, check the real date in the decision."
      className={`shrink-0 rounded-full px-1.5 py-0.5 text-caption font-semibold tabular-nums ${tone}`}
    >
      {label}
    </span>
  );
}

function Toggle({ on, label, count, onClick }: { on: boolean; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-caption font-medium transition-colors ${
        on ? 'border-brand-700 bg-brand-700 text-white' : 'border-fog-300 bg-white/70 text-fog-700 hover:bg-fog-100'
      }`}
    >
      {label}
      <span className={`tabular-nums ${on ? 'text-white/75' : 'text-fog-500'}`}>{count}</span>
    </button>
  );
}

function GroupCard({
  g,
  index,
  focusedId,
  onFocus,
}: {
  g: RankGroup;
  index: number;
  focusedId: string | null;
  onFocus: (id: string) => void;
}) {
  const many = g.items.length > 1;
  const selected = focusedId != null && g.items.some((i) => i.id === focusedId);
  const chips = reasonChips(g.best);
  return (
    <div className="rise" style={{ '--i': Math.min(index, 10) } as CSSProperties}>
      <button
        type="button"
        onClick={() => onFocus(g.best.id)}
        aria-pressed={selected}
        className={`flex w-full gap-2.5 rounded-xl border p-2.5 text-left transition-all duration-200 ${
          selected
            ? 'border-brand-500 bg-brand-50 shadow-card'
            : 'border-fog-200 bg-white hover:-translate-y-px hover:border-fog-300 hover:shadow-card'
        }`}
      >
        <span
          title="Look-first rank: a work-list order, not a measure of risk"
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-small font-bold tabular-nums ${BADGE[rankBand(g.best.rank)]}`}
        >
          {g.best.rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="font-display text-body font-medium leading-tight text-fog-900">{g.place}</span>
            <DaysChip days={g.soonest} />
          </span>
          <span className="mt-0.5 block text-caption text-fog-500">
            {many ? `${g.items.length} notices · ${g.areaHa} ha` : `${g.best.type} · ${g.best.areaHa ?? '?'} ha`}
          </span>
          {chips.length ? (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {chips.map((c) => (
                <span key={c.key} className="rounded-full bg-fog-100 px-1.5 py-0.5 text-caption font-medium text-fog-700">
                  {c.label}
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </button>

      {many ? (
        <details className="group mt-1 px-1">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-1.5 py-1 text-caption font-medium text-fog-600 hover:bg-fog-100/70">
            <ChevronRight className="h-3 w-3 transition-transform duration-300 group-open:rotate-90" />
            Show all {g.items.length} notices
          </summary>
          <ul className="mt-0.5 space-y-0.5 pb-1">
            {g.items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => onFocus(i.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-caption transition-colors ${
                    i.id === focusedId ? 'bg-brand-50 text-brand-800' : 'text-fog-700 hover:bg-fog-100'
                  }`}
                >
                  <span className="w-8 shrink-0 font-semibold tabular-nums">{i.rank}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {i.type} · {i.areaHa ?? '?'} ha
                  </span>
                  <DaysChip days={i.daysLeft} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

const fellingName = (code: WorkCodeFilterId) =>
  code === OTHER_WORK_CODE ? 'Other' : (/\((.*)\)/.exec(WORK_TYPE_LABELS[code])?.[1] ?? code);

/** The filters shared with the map: changing one changes both. */
export interface SharedFilters {
  insideOnly: boolean;
  onInsideOnly: (on: boolean) => void;
  workCodes: WorkCodeFilterId[];
  onToggleWorkCode: (code: WorkCodeFilterId) => void;
  zoneKinds: HabitatLayerId[];
  onToggleZoneKind: (kind: HabitatLayerId) => void;
  onReset: () => void;
}

interface LookFirstListProps {
  feed: RankFeed;
  focusedPermitId: string | null;
  onFocus: (permitId: string) => void;
  shared: SharedFilters;
  /** Shown at the end of the list when the area report exists. */
  onShowAreas?: () => void;
}

/**
 * The one list: what to open first. A switch picks all risky notices or only those inside protected areas; one Filter
 * button holds the rest. The felling types and protected-area kinds are the map's own filters, so list and map agree.
 */
export function LookFirstList({ feed, focusedPermitId, onFocus, shared, onShowAreas }: LookFirstListProps) {
  const [local, setLocal] = useState<Pick<FeedFilter, 'county' | 'urgent' | 'nestingGap'>>({ county: null, urgent: false, nestingGap: false });
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const setFilter = (patch: Partial<typeof local>) => {
    setLocal((f) => ({ ...f, ...patch }));
    setLimit(PAGE);
  };

  const allTypes = shared.workCodes.length === ALL_WORK_CODE_FILTERS.length;
  const allKinds = shared.zoneKinds.length === HABITAT_LAYERS.length;
  const filter: FeedFilter = useMemo(
    () => ({
      ...NO_FILTER,
      ...local,
      insideOnly: shared.insideOnly,
      workCodes: allTypes ? null : new Set(shared.workCodes),
      zoneKinds: allKinds ? null : new Set(shared.zoneKinds),
    }),
    [local, shared.insideOnly, shared.workCodes, shared.zoneKinds, allTypes, allKinds],
  );

  const counties = useMemo(() => {
    const n = new Map<string, number>();
    for (const i of feed.items) if (i.county) n.set(i.county, (n.get(i.county) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [feed]);
  const groups = useMemo(() => groupByPlace(filterFeed(feed.items, filter)), [feed, filter]);
  const count = (patch: Partial<FeedFilter>) => filterFeed(feed.items, { ...filter, ...patch }).length;

  const { notices, scored, open: openCount } = feed.coverage;
  const share = notices ? scored / notices : 1;
  const updated = new Date(feed.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const active =
    (local.county != null ? 1 : 0) + (local.urgent ? 1 : 0) + (local.nestingGap ? 1 : 0) + (allTypes ? 0 : 1) + (shared.insideOnly && !allKinds ? 1 : 0);
  const reset = () => {
    setLocal({ county: null, urgent: false, nestingGap: false });
    shared.onReset();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-fog-200/80 px-3 py-2.5">
        <div className="flex gap-1.5">
          <div role="radiogroup" aria-label="Which notices" className="flex flex-1 rounded-lg bg-fog-100 p-0.5">
            {([
              [false, 'All risky', count({ insideOnly: false })],
              [true, 'In protected areas', count({ insideOnly: true })],
            ] as const).map(([on, label, n]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={shared.insideOnly === on}
                onClick={() => {
                  shared.onInsideOnly(on);
                  setLimit(PAGE);
                }}
                className={`flex-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-small font-semibold transition-all ${
                  shared.insideOnly === on ? 'bg-white text-fog-900 shadow-sm' : 'text-fog-500 hover:text-fog-800'
                }`}
              >
                {label} <span className="font-normal tabular-nums text-fog-500">{n}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={active ? `Filters, ${active} on` : 'Filters'}
            title="Filters"
            className={`relative grid w-9 shrink-0 place-items-center rounded-lg border transition-colors ${
              open || active ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-fog-300 text-fog-700 hover:bg-fog-100'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {active ? (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand-700 px-1 text-[10px] font-bold text-white">
                {active}
              </span>
            ) : null}
          </button>
        </div>

        {open ? (
          <div className="space-y-3 pt-1">
            <select
              aria-label="County"
              value={local.county ?? ''}
              onChange={(e) => setFilter({ county: e.target.value || null })}
              className="w-full rounded-lg border border-fog-300 bg-white/80 px-2 py-1.5 text-small text-fog-800 focus:border-brand-500 focus:outline-none"
            >
              <option value="">All counties</option>
              {counties.map(([name, n]) => (
                <option key={name} value={name}>
                  {name.replace(' maakond', '')} ({n})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              <Toggle on={local.urgent} label="7 days or less" count={count({ urgent: true })} onClick={() => setFilter({ urgent: !local.urgent })} />
              <Toggle
                on={local.nestingGap}
                label="No nesting condition"
                count={count({ nestingGap: true })}
                onClick={() => setFilter({ nestingGap: !local.nestingGap })}
              />
            </div>
            <div>
              <p className="eyebrow mb-1 text-fog-500">Felling types</p>
              <div className="flex flex-wrap gap-1.5">
                {ALL_WORK_CODE_FILTERS.map((code) => {
                  const on = shared.workCodes.includes(code);
                  return (
                    <Chip key={code} on={on} label={fellingName(code)} disabled={on && shared.workCodes.length === 1} onClick={() => shared.onToggleWorkCode(code)} />
                  );
                })}
              </div>
            </div>
            {shared.insideOnly ? (
              <div>
                <p className="eyebrow mb-1 text-fog-500">Protected area kinds</p>
                <div className="flex flex-wrap gap-1.5">
                  {HABITAT_LAYERS.map((l) => {
                    const on = shared.zoneKinds.includes(l.id);
                    return (
                      <Chip key={l.id} on={on} label={l.label} title={l.hint} disabled={on && shared.zoneKinds.length === 1} onClick={() => shared.onToggleZoneKind(l.id)} />
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-caption text-fog-500">
              <span>The map shows the same notices.</span>
              {active ? (
                <button type="button" onClick={reset} className="font-semibold text-brand-700 hover:text-brand-900">
                  Reset
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
        {share < 0.9 ? (
          <p className="flex gap-1.5 rounded-lg bg-[#fdf3e0] px-2.5 py-2 text-caption leading-snug text-[#80540a]">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              Only {Math.round(share * 100)}% of the last {feed.windowDays} days is scored ({scored.toLocaleString()} of {notices.toLocaleString()}).
            </span>
          </p>
        ) : null}

        {groups.length === 0 ? (
          <div className="px-2 py-8 text-center text-small text-fog-500">
            <p>Nothing matches.</p>
            {active ? (
              <button type="button" onClick={reset} className="mt-1 font-semibold text-brand-700 hover:text-brand-900">
                Reset filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {groups.slice(0, limit).map((g, i) => (
              <GroupCard key={g.place} g={g} index={i} focusedId={focusedPermitId} onFocus={onFocus} />
            ))}
            {groups.length > limit ? (
              <button
                type="button"
                onClick={() => setLimit((l) => l + PAGE)}
                className="w-full rounded-lg border border-fog-300 bg-white/70 py-1.5 text-small font-medium text-fog-700 transition-colors hover:bg-fog-100"
              >
                Show {Math.min(PAGE, groups.length - limit)} more places
              </button>
            ) : null}
          </>
        )}

        {onShowAreas ? (
          <button
            type="button"
            onClick={onShowAreas}
            className="mt-1 flex w-full items-center justify-between rounded-lg px-1 py-2 text-small font-semibold text-brand-700 hover:text-brand-900"
          >
            Browse by protected area <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}

        <p className="px-1 pb-1 pt-1 text-caption leading-snug text-fog-500">
          Updated {updated}. {feed.items.length < openCount ? `The top ${feed.items.length} of ${openCount.toLocaleString()} open notices. ` : ''}
          The order is a work list, not a measure of risk and not a finding that a notice is unlawful.
        </p>
      </div>
    </div>
  );
}

function Chip({ on, label, title, disabled, onClick }: { on: boolean; label: string; title?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? 'At least one stays on' : title}
      aria-pressed={on}
      className={`rounded-full border px-2 py-1 text-caption font-medium transition-colors disabled:cursor-not-allowed ${
        on ? 'border-brand-700 bg-brand-700 text-white' : 'border-fog-300 bg-white/70 text-fog-600 hover:bg-fog-100'
      }`}
    >
      {label}
    </button>
  );
}
