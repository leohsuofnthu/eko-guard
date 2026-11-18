import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import {
  DATE_WINDOWS,
  PERMIT_CAP,
  REGION_PRESETS,
  type DateWindowId,
  type RegionId,
} from '../../config/regions';
import type { WatchSettings } from '../../hooks/useWatchAlerts';
import type {
  ApiSourceStates,
  ApiSourceStatus,
  PermitCoverage,
} from '../../types';
import { CumulusMark } from '../brand/CumulusMark';

const REGION_OPTIONS = Object.values(REGION_PRESETS);

function StatusIcon({ status }: { status: ApiSourceStatus }) {
  if (status === 'idle') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-fog-400" />;
  }
  if (status === 'loading') {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-fog-500" />;
  }
  if (status === 'live') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-500" />;
  }
  if (status === 'fallback') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-sun" />;
  }
  return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-ember" />;
}

function statusLabel(status: ApiSourceStatus): string {
  switch (status) {
    case 'idle':
      return 'Click Load';
    case 'loading':
      return 'Connecting…';
    case 'live':
      return 'Live data';
    case 'fallback':
      return 'Demo data';
    case 'error':
      return 'Unavailable';
  }
}

/** Custom list avoids Windows native <select> with invisible white-on-white options. */
function RegionPicker({
  regionId,
  onRegionChange,
}: {
  regionId: RegionId;
  onRegionChange: (id: RegionId) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = REGION_PRESETS[regionId];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-2.5 py-1.5 text-left text-small text-fog-900 outline-none hover:border-brand-400 focus:border-brand-500"
      >
        <span className="min-w-0 truncate">
          <span className="text-small font-semibold">{current.label}</span>
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-fog-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Monitor area"
          className="absolute left-0 top-full z-[1100] mt-1 max-h-72 w-56 overflow-y-auto rounded-lg border border-fog-200 bg-white py-1 shadow-float"
        >
          {REGION_OPTIONS.map((r) => {
            const selected = r.id === regionId;
            return (
              <li key={r.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    onRegionChange(r.id);
                    setOpen(false);
                  }}
                  className={`flex w-full flex-col px-2.5 py-1.5 text-left text-small transition-colors ${
                    selected ? 'bg-brand-50 text-brand-800' : 'bg-white text-fog-800 hover:bg-fog-100'
                  }`}
                >
                  <span className="font-display text-body font-medium">{r.label}</span>
                  <span className="text-caption text-fog-500">{r.hint}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export interface TopBarProps {
  sources: ApiSourceStates;
  conflictCount?: number;
  regionId: RegionId;
  dateWindowId: DateWindowId;
  /** How much of the chosen window is on the map; a note says when the cap cut it. */
  permitCoverage?: PermitCoverage | null;
  onRegionChange: (id: RegionId) => void;
  onDateWindowChange: (id: DateWindowId) => void;
  watch: WatchSettings;
  onWatchChange: (patch: Partial<WatchSettings>) => void;
  lastSyncedAt: number | null;
  onRefresh: () => void;
  /** The permit open in the right panel, if any: area and time step aside until the user goes back. */
  focusPermitId?: string | null;
  onBack?: () => void;
  /** Search: a notice number opens that permit; a place name opens the best-ranked notice there. */
  onSearch?: (query: string) => string | null;
}

/** One box for a notice number or a place. Returns a short message when nothing matched. */
function SearchBox({ onSearch }: { onSearch: (q: string) => string | null }) {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const query = q.trim();
        if (!query) return;
        const m = onSearch(query);
        setMsg(m);
        if (!m) setQ('');
      }}
      // A row of its own on a phone (it would shrink to an icon there); inline on wider screens.
      className="relative order-last basis-full sm:order-none sm:basis-auto sm:min-w-0 sm:flex-1 sm:max-w-56"
    >
      <Search aria-hidden className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fog-400" />
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setMsg(null);
        }}
        placeholder="Notice number or place"
        aria-label="Search for a notice number or a place"
        className="w-full rounded-lg border border-fog-300 bg-white py-1.5 pl-7 pr-2 text-small text-fog-900 placeholder:text-fog-400 focus:border-brand-500 focus:outline-none"
      />
      {msg ? (
        <p role="status" className="absolute left-0 top-full mt-1 w-64 rounded-md border border-fog-200 bg-white px-2 py-1 text-caption text-fog-700 shadow-card">
          {msg}
        </p>
      ) : null}
    </form>
  );
}

/** True only when the map cap really cut the window (the server holds more than the map could load). */
function isCut(c: PermitCoverage | null | undefined): c is PermitCoverage {
  if (!c) return false;
  return c.shown >= PERMIT_CAP && (c.total == null || c.total > c.shown);
}

/**
 * The one bar across the top: brand, what the map loads (area and time), and a few icons. Everything else lives in
 * the list on the right, so there is no left panel.
 */
export function TopBar({
  sources,
  conflictCount = 0,
  regionId,
  dateWindowId,
  permitCoverage,
  onRegionChange,
  onDateWindowChange,
  watch,
  onWatchChange,
  lastSyncedAt,
  onRefresh,
  focusPermitId = null,
  onSearch,
}: TopBarProps) {
  const states = [sources.metsaregister, sources.eelis];
  const overallStatus: ApiSourceStatus = states.includes('error')
    ? 'error'
    : states.includes('fallback')
      ? 'fallback'
      : states.includes('loading')
        ? 'loading'
        : states.every((x) => x === 'live')
          ? 'live'
          : 'idle';
  const locked = focusPermitId != null;
  const cut = isCut(permitCoverage);

  return (
    <header className="relative z-[1000] flex shrink-0 flex-wrap items-center gap-2 border-b border-fog-200 bg-white/90 px-3 py-2 backdrop-blur-md">
      <CumulusMark size={28} className="shrink-0" />
      <h1 className="mr-1 hidden font-display text-heading font-medium text-brand-900 sm:block">Cumulus</h1>
      {onSearch ? <SearchBox onSearch={onSearch} /> : null}

      {locked ? null : (
        <div className="flex min-w-0 items-center gap-1.5">
          <RegionPicker regionId={regionId} onRegionChange={onRegionChange} />
          {/* Segmented on a wide screen, a select on a phone. */}
          <div role="radiogroup" aria-label="Time window" className="hidden rounded-lg bg-fog-100 p-0.5 md:flex">
            {DATE_WINDOWS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={dateWindowId === d.id}
                onClick={() => onDateWindowChange(d.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-small font-semibold transition-all ${
                  dateWindowId === d.id ? 'bg-white text-fog-900 shadow-sm' : 'text-fog-500 hover:text-fog-800'
                }`}
              >
                {d.label.replace('Last ', '')}
              </button>
            ))}
          </div>
          <select
            aria-label="Time window"
            value={dateWindowId}
            onChange={(e) => onDateWindowChange(e.target.value as DateWindowId)}
            className="rounded-lg border border-fog-300 bg-white px-1.5 py-1.5 text-small font-semibold text-fog-900 md:hidden"
          >
            {DATE_WINDOWS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label.replace('Last ', '')}
              </option>
            ))}
          </select>
          {cut ? (
            <span
              className="hidden truncate text-caption text-fog-500 lg:inline"
              title={`The map holds the newest ${permitCoverage.shown.toLocaleString()}${permitCoverage.total != null ? ` of ${permitCoverage.total.toLocaleString()}` : ''} notices. Choose a smaller area to see them all.`}
            >
              Newest {permitCoverage.shown.toLocaleString()}
              {permitCoverage.total != null ? ` of ${permitCoverage.total.toLocaleString()}` : ''} on the map
            </span>
          ) : null}
        </div>
      )}

      <div className="ml-auto flex items-center gap-0.5 text-fog-500">
        {overallStatus === 'error' || overallStatus === 'fallback' ? (
          <span className="mr-1 inline-flex items-center gap-1 text-caption" title={statusLabel(overallStatus)}>
            <StatusIcon status={overallStatus} />
            <span className="hidden sm:inline">{statusLabel(overallStatus)}</span>
          </span>
        ) : null}
        {conflictCount > 0 ? (
          <span
            className="mr-1 hidden rounded-full bg-ember/10 px-1.5 py-0.5 text-caption font-semibold tabular-nums text-ember sm:inline"
            title="Notices on the map that touch a protected area"
          >
            {conflictCount} flagged
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => {
            const next = !watch.enabled;
            if (next && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
            onWatchChange({ enabled: next });
          }}
          aria-pressed={watch.enabled}
          title={watch.enabled ? `Alerts on: checks every ${watch.pollMinutes} min` : 'Alerts off: turn on to be told about new flagged notices'}
          className={`rounded-md p-1.5 hover:bg-fog-100 ${watch.enabled ? 'text-brand-700' : ''}`}
        >
          {watch.enabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onRefresh}
          title={lastSyncedAt ? `Refresh (last ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : 'Syncing…'}
          className="rounded-md p-1.5 hover:bg-fog-100"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
        <a href="/help/" title="How it works" className="rounded-md p-1.5 text-brand-700 hover:bg-brand-50">
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">How it works</span>
        </a>
      </div>
    </header>
  );
}
