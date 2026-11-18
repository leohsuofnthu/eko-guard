import { ChevronRight, Rss, Star } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  areaFeedPath,
  daysLeft,
  filterAreas,
  newSince,
  sortAreas,
  trendOf,
  type AreaEntry,
  type AreaReport,
  type AreaSort,
  type Trend,
} from '../../services/areaReport';

const PAGE = 30;
const WATCH_KEY = 'cumulus-watched-areas';

/** Watched areas and the day each was last opened. Kept in this browser only; nothing is sent anywhere. */
export type Watched = Record<string, string>;

export function loadWatched(): Watched {
  try {
    const raw = localStorage.getItem(WATCH_KEY);
    return raw ? (JSON.parse(raw) as Watched) : {};
  } catch {
    return {};
  }
}

export function saveWatched(w: Watched) {
  try {
    localStorage.setItem(WATCH_KEY, JSON.stringify(w));
  } catch {
    /* private mode or a full store: watching then lasts for this visit only */
  }
}

const TREND: Record<Trend, { label: string; tone: string } | null> = {
  rising: { label: 'rising', tone: 'bg-[#fdece8] text-[#9c2d17]' },
  falling: { label: 'falling', tone: 'bg-brand-50 text-brand-800' },
  steady: { label: 'steady', tone: 'bg-fog-100 text-fog-600' },
  quiet: null,
};

/** Ha of notices per year as small bars; the tallest year fills the height. */
function YearBars({ years, firstYear }: { years: number[]; firstYear: number }) {
  const max = Math.max(...years, 0.1);
  const w = 6;
  const gap = 2;
  const h = 22;
  return (
    <svg
      width={years.length * (w + gap)}
      height={h}
      role="img"
      aria-label={`Hectares under notices per year, ${firstYear} to ${firstYear + years.length - 1}`}
      className="shrink-0"
    >
      {years.map((v, i) => {
        const bh = Math.max(1, Math.round((v / max) * h));
        return (
          <rect key={i} x={i * (w + gap)} y={h - bh} width={w} height={bh} rx={1} className={i === years.length - 1 ? 'fill-brand-600' : 'fill-fog-300'}>
            <title>{`${firstYear + i}: ${v} ha`}</title>
          </rect>
        );
      })}
    </svg>
  );
}

function AreaCard({
  a,
  firstYear,
  open,
  watched,
  fresh,
  focusedId,
  onToggle,
  onWatch,
  onFocus,
}: {
  a: AreaEntry;
  firstYear: number;
  open: boolean;
  watched: boolean;
  fresh: number;
  focusedId: string | null;
  onToggle: () => void;
  onWatch: () => void;
  onFocus: (id: string) => void;
}) {
  const trend = TREND[trendOf(a)];
  const pct = Math.round(a.share2018 * 100);
  const now = Date.now();
  return (
    <div className={`rounded-xl border bg-white transition-shadow ${open ? 'border-brand-500 shadow-card' : 'border-fog-200 hover:border-fog-300 hover:shadow-card'}`}>
      <div className="flex items-start gap-1 p-2.5 pb-2">
        <button type="button" onClick={onToggle} aria-expanded={open} className="min-w-0 flex-1 text-left">
          <span className="flex items-start gap-1.5">
            <ChevronRight className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-fog-400 transition-transform duration-300 ${open ? 'rotate-90' : ''}`} />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-body font-medium leading-tight text-fog-900">{a.name}</span>
              <span className="mt-0.5 block text-caption text-fog-500">
                {a.kind} · {a.ha.toLocaleString()} ha{a.county ? ` · ${a.county.replace(' maakond', '')}` : ''}
              </span>
            </span>
            {fresh > 0 ? (
              <span className="shrink-0 rounded-full bg-ember px-1.5 py-0.5 text-caption font-semibold tabular-nums text-white" title="Notices approved since you last opened this area">
                {fresh} new
              </span>
            ) : null}
          </span>
          <span className="mt-2 flex items-end gap-3 pl-5">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between text-caption text-fog-600">
                <span>
                  <span className="font-semibold tabular-nums text-fog-900">{pct}%</span> under notices since {firstYear}
                </span>
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-fog-100">
                <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.max(2, pct)}%` }} />
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-1 text-caption text-fog-600">
                <span className="tabular-nums">{a.ha12m} ha in 12 months</span>
                {trend ? <span className={`rounded-full px-1.5 py-0.5 font-medium ${trend.tone}`}>{trend.label}</span> : null}
                {a.n90 > 0 ? <span className="rounded-full bg-fog-100 px-1.5 py-0.5 font-medium tabular-nums text-fog-700">{a.n90} in 90 days</span> : null}
              </span>
            </span>
            <YearBars years={a.years} firstYear={firstYear} />
          </span>
        </button>
        <button
          type="button"
          onClick={onWatch}
          aria-pressed={watched}
          aria-label={watched ? `Stop watching ${a.name}` : `Watch ${a.name}`}
          title={watched ? 'Watching: new notices are marked when you come back' : 'Watch this area'}
          className="shrink-0 rounded-md p-1 transition-colors hover:bg-fog-100"
        >
          <Star className={`h-4 w-4 ${watched ? 'fill-sun text-sun' : 'text-fog-400'}`} />
        </button>
      </div>

      {open ? (
        <div className="border-t border-fog-200/80 px-2.5 py-2">
          {a.recent.length ? (
            <ul className="space-y-0.5">
              {a.recent.map((n) => {
                const d = daysLeft(n.approved, now);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => onFocus(n.id)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-caption transition-colors ${
                        n.id === focusedId ? 'bg-brand-50 text-brand-800' : 'text-fog-700 hover:bg-fog-100'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {n.type} · {n.areaHa ?? '?'} ha · {n.approved}
                      </span>
                      <span
                        title="Days left to challenge. An estimate: 30 days from approval, check the real date in the decision."
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-caption font-semibold tabular-nums ${
                          d <= 0 ? 'bg-fog-100 text-fog-500' : d <= 7 ? 'bg-[#fdece8] text-[#9c2d17]' : 'bg-[#fdf3e0] text-[#80540a]'
                        }`}
                      >
                        {d <= 0 ? 'closed' : `${d} d`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-1 text-caption text-fog-500">No notice approved here in the last 60 days.</p>
          )}
          {a.also?.length ? <p className="mt-1.5 px-1 text-caption leading-snug text-fog-500">Same outline: {a.also.join('; ')}.</p> : null}
          <a
            href={areaFeedPath(a.id)}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-caption font-medium text-brand-700 hover:bg-brand-50"
            title="An Atom feed of new notices in this area. Add it to a feed reader, or to a feed-to-email service to get them by email."
          >
            <Rss className="h-3 w-3" />
            Follow this area (feed)
          </a>
        </div>
      ) : null}
    </div>
  );
}

interface AreasListProps {
  report: AreaReport;
  focusedPermitId: string | null;
  onFocus: (permitId: string) => void;
}

/** Every designated area with notices: how much of it, how fast, what is new. Star an area to watch it. */
export function AreasList({ report, focusedPermitId, onFocus }: AreasListProps) {
  const [text, setText] = useState('');
  const [layerId, setLayerId] = useState<string | null>(null);
  const [sort, setSort] = useState<AreaSort>('active');
  const [openId, setOpenId] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [watched, setWatched] = useState<Watched>(loadWatched);

  const kinds = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of report.areas) m.set(a.layerId, a.kind);
    return [...m.entries()];
  }, [report]);

  const shown = useMemo(() => sortAreas(filterAreas(report.areas, { text, layerId, county: null }), sort), [report, text, layerId, sort]);
  const mine = shown.filter((a) => a.id in watched);
  const rest = shown.filter((a) => !(a.id in watched));
  const today = new Date().toISOString().slice(0, 10);

  const update = (next: Watched) => {
    setWatched(next);
    saveWatched(next);
  };
  const toggleWatch = (a: AreaEntry) => {
    const next = { ...watched };
    if (a.id in next) delete next[a.id];
    else next[a.id] = ''; // never opened yet: everything recent counts as new
    update(next);
  };
  const toggleOpen = (a: AreaEntry) => {
    const opening = openId !== a.id;
    setOpenId(opening ? a.id : null);
    if (opening && a.id in watched && watched[a.id] !== today) update({ ...watched, [a.id]: today });
  };
  const card = (a: AreaEntry) => (
    <AreaCard
      key={a.id}
      a={a}
      firstYear={report.firstYear}
      open={openId === a.id}
      watched={a.id in watched}
      fresh={a.id in watched ? newSince(a, watched[a.id] || undefined) : 0}
      focusedId={focusedPermitId}
      onToggle={() => toggleOpen(a)}
      onWatch={() => toggleWatch(a)}
      onFocus={onFocus}
    />
  );
  const updated = new Date(report.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-fog-200/80 px-3 py-2.5">
        <input
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="Find an area by name"
          aria-label="Find an area by name"
          className="w-full rounded-lg border border-fog-300 bg-white/80 px-2 py-1.5 text-small text-fog-800 placeholder:text-fog-400 focus:border-brand-500 focus:outline-none"
        />
        <div className="flex gap-1.5">
          <select
            aria-label="Kind of area"
            value={layerId ?? ''}
            onChange={(e) => {
              setLayerId(e.target.value || null);
              setLimit(PAGE);
            }}
            className="min-w-0 flex-1 rounded-lg border border-fog-300 bg-white/80 px-2 py-1.5 text-small text-fog-800 focus:border-brand-500 focus:outline-none"
          >
            <option value="">All kinds</option>
            {kinds.map(([id, kind]) => (
              <option key={id} value={id}>
                {kind.charAt(0).toUpperCase() + kind.slice(1)}
              </option>
            ))}
          </select>
          <select
            aria-label="Order"
            value={sort}
            onChange={(e) => setSort(e.target.value as AreaSort)}
            className="min-w-0 flex-1 rounded-lg border border-fog-300 bg-white/80 px-2 py-1.5 text-small text-fog-800 focus:border-brand-500 focus:outline-none"
          >
            <option value="active">Busiest now</option>
            <option value="share">Most covered</option>
            <option value="rising">Rising fastest</option>
          </select>
        </div>
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
        {mine.length ? (
          <>
            <p className="px-1 text-caption font-semibold text-fog-700">Watching</p>
            {mine.map(card)}
            <p className="px-1 pt-1 text-caption font-semibold text-fog-700">All areas</p>
          </>
        ) : (
          <p className="rounded-lg bg-brand-50 px-2.5 py-2 text-caption leading-snug text-brand-800">
            Star an area to watch it: when you come back, its new notices are marked. Open an area to follow it by feed.
          </p>
        )}

        {shown.length === 0 ? <p className="px-2 py-8 text-center text-small text-fog-500">No area matches.</p> : rest.slice(0, limit).map(card)}
        {rest.length > limit ? (
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE)}
            className="w-full rounded-lg border border-fog-300 bg-white/70 py-1.5 text-small font-medium text-fog-700 transition-colors hover:bg-fog-100"
          >
            Show {Math.min(PAGE, rest.length - limit)} more areas
          </button>
        ) : null}

        <p className="px-1 pb-1 pt-2 text-caption leading-snug text-fog-500">
          Updated {updated}. {report.areas.length} of {report.measured} designated areas of 10 ha or more have notices since {report.firstYear}. A notice counts when
          its centre lies inside the area and counts whole, so the shares are upper-end figures. A notice shows intent, not proof of felling.
        </p>
      </div>
    </div>
  );
}
