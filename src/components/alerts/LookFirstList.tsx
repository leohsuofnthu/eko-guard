import { ChevronRight, Info } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';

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
      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${tone}`}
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
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-medium transition-colors ${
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
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums ${BADGE[rankBand(g.best.rank)]}`}
        >
          {g.best.rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="font-display text-[14px] font-medium leading-tight text-fog-900">{g.place}</span>
            <DaysChip days={g.soonest} />
          </span>
          <span className="mt-0.5 block text-[11px] text-fog-500">
            {many ? `${g.items.length} notices · ${g.areaHa} ha` : `${g.best.type} · ${g.best.areaHa ?? '?'} ha`}
          </span>
          {chips.length ? (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {chips.map((c) => (
                <span key={c.key} className="rounded-full bg-fog-100 px-1.5 py-0.5 text-[10.5px] font-medium text-fog-700">
                  {c.label}
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </button>

      {many ? (
        <details className="group mt-1 px-1">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-fog-600 hover:bg-fog-100/70">
            <ChevronRight className="h-3 w-3 transition-transform duration-300 group-open:rotate-90" />
            Show all {g.items.length} notices
          </summary>
          <ul className="mt-0.5 space-y-0.5 pb-1">
            {g.items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => onFocus(i.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[11px] transition-colors ${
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

interface LookFirstListProps {
  feed: RankFeed;
  focusedPermitId: string | null;
  onFocus: (permitId: string) => void;
}

/** The ranked list: what to open first, with the reasons as small labels. Filters narrow it; counts show what each would keep. */
export function LookFirstList({ feed, focusedPermitId, onFocus }: LookFirstListProps) {
  const [filter, setFilterState] = useState<FeedFilter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const setFilter = (patch: Partial<FeedFilter>) => {
    setFilterState((f) => ({ ...f, ...patch }));
    setLimit(PAGE);
  };

  const counties = useMemo(() => {
    const n = new Map<string, number>();
    for (const i of feed.items) if (i.county) n.set(i.county, (n.get(i.county) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [feed]);
  const groups = useMemo(() => groupByPlace(filterFeed(feed.items, filter)), [feed, filter]);
  // What a toggle keeps, given the other filters: always with it switched on, so an active toggle shows its own result.
  const count = (patch: Partial<FeedFilter>) => filterFeed(feed.items, { ...filter, ...patch }).length;

  const { notices, scored, open } = feed.coverage;
  const share = notices ? scored / notices : 1;
  const updated = new Date(feed.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const filtering = filter.county != null || filter.nestingGap || filter.insideArea || filter.urgent;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-fog-200/80 px-3 py-2.5">
        <select
          aria-label="County"
          value={filter.county ?? ''}
          onChange={(e) => setFilter({ county: e.target.value || null })}
          className="w-full rounded-lg border border-fog-300 bg-white/80 px-2 py-1.5 text-[12px] text-fog-800 focus:border-brand-500 focus:outline-none"
        >
          <option value="">All counties</option>
          {counties.map(([name, n]) => (
            <option key={name} value={name}>
              {name.replace(' maakond', '')} ({n})
            </option>
          ))}
        </select>
        {/* One scrolling row on a phone, so the first card stays in view; wraps on a wide screen. */}
        <div className="custom-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 lg:flex-wrap lg:overflow-visible">
          <Toggle on={filter.urgent} label="7 days or less" count={count({ urgent: true })} onClick={() => setFilter({ urgent: !filter.urgent })} />
          <Toggle
            on={filter.nestingGap}
            label="No nesting condition"
            count={count({ nestingGap: true })}
            onClick={() => setFilter({ nestingGap: !filter.nestingGap })}
          />
          <Toggle
            on={filter.insideArea}
            label="Inside a designated area"
            count={count({ insideArea: true })}
            onClick={() => setFilter({ insideArea: !filter.insideArea })}
          />
        </div>
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
        {share < 0.9 ? (
          <p className="flex gap-1.5 rounded-lg bg-[#fdf3e0] px-2.5 py-2 text-[11px] leading-snug text-[#80540a]">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              Only {Math.round(share * 100)}% of the last {feed.windowDays} days is scored ({scored.toLocaleString()} of {notices.toLocaleString()}).
              <span className="hidden lg:inline"> Notices not scored yet cannot appear here.</span>
            </span>
          </p>
        ) : null}

        {groups.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-fog-500">
            {filtering ? 'Nothing matches these filters.' : 'No scored notice is open to challenge.'}
          </p>
        ) : (
          <>
            {groups.slice(0, limit).map((g, i) => (
              <GroupCard key={g.place} g={g} index={i} focusedId={focusedPermitId} onFocus={onFocus} />
            ))}
            {groups.length > limit ? (
              <button
                type="button"
                onClick={() => setLimit((l) => l + PAGE)}
                className="w-full rounded-lg border border-fog-300 bg-white/70 py-1.5 text-[11.5px] font-medium text-fog-700 transition-colors hover:bg-fog-100"
              >
                Show {Math.min(PAGE, groups.length - limit)} more places
              </button>
            ) : null}
          </>
        )}

        <p className="px-1 pb-1 pt-2 text-[10.5px] leading-snug text-fog-500">
          Updated {updated}. {feed.items.length < open ? `The top ${feed.items.length} of ${open.toLocaleString()} open notices. ` : ''}
          The order is a work list, not a measure of risk and not a finding that a notice is unlawful.
        </p>
      </div>
    </div>
  );
}
