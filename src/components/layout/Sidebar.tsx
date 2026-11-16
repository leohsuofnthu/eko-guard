import {
  AlertCircle,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import {
  DATE_WINDOWS,
  PERMIT_CAP,
  REGION_PRESETS,
  type DateWindowId,
  type RegionId,
} from '../../config/regions';
import {
  ALL_WORK_CODE_FILTERS,
  OTHER_WORK_CODE,
  UNKNOWN_WORK_CODE_COLORS,
  WORK_CODE_MAP_COLORS,
  WORK_TYPE_LABELS,
  type WorkCodeFilterId,
} from '../../config/fellingTypes';
import type { WatchSettings } from '../../hooks/useWatchAlerts';
import { HABITAT_LAYERS } from '../../config/habitatLayers';
import type {
  ApiSourceStates,
  ApiSourceStatus,
  HabitatLayerId,
  PermitCoverage,
} from '../../types';
import { CumulusMark } from '../brand/CumulusMark';
import { NordicForest } from '../brand/NordicForest';

const REGION_OPTIONS = Object.values(REGION_PRESETS);

/** "Lageraie (Clear-cutting)" → English name first, Estonian name as the small line. */
function fellingName(code: WorkCodeFilterId): { name: string; sub: string } {
  if (code === OTHER_WORK_CODE) return { name: 'Other or unknown', sub: 'Notices without a felling type' };
  const m = /^(.*?) \((.*)\)$/.exec(WORK_TYPE_LABELS[code]);
  return m ? { name: m[2], sub: m[1] } : { name: WORK_TYPE_LABELS[code], sub: '' };
}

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
      return 'Live WFS';
    case 'fallback':
      return 'Demo data';
    case 'error':
      return 'Unavailable';
  }
}

const SECTION_TITLE = 'mb-1.5 font-display text-[14px] font-medium tracking-tight text-fog-800';

/** One checkable row: a custom box (green when ticked), an optional colour dot, the full name, an optional small line. */
function CheckRow({
  checked,
  onChange,
  label,
  sub,
  swatch,
  title,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  sub?: string;
  swatch?: string;
  title?: string;
}) {
  return (
    <li title={title}>
      <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 transition-colors hover:bg-fog-100/80">
        <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
        <span
          aria-hidden
          className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 ${
            checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-fog-300 bg-white'
          }`}
        >
          {checked ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : null}
        </span>
        {swatch ? <i aria-hidden className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm border border-black/15" style={{ background: swatch }} /> : null}
        <span className="min-w-0 leading-tight">
          <span className="block font-display text-[13px] font-medium text-fog-800">{label}</span>
          {sub ? <span className="block text-[10.5px] text-fog-500">{sub}</span> : null}
        </span>
      </label>
    </li>
  );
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
    <div ref={rootRef} className="relative z-[60]">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-fog-300 bg-white px-2.5 py-2 text-left text-xs text-fog-900 shadow-sm outline-none hover:border-brand-400 focus:border-brand-500"
      >
        <span className="min-w-0 truncate">
          <span className="font-display text-[13px] font-medium">{current.label}</span>
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-fog-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Monitor area"
          className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-fog-200 bg-white py-1 shadow-float"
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
                  className={`flex w-full flex-col px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selected ? 'bg-brand-50 text-brand-800' : 'bg-white text-fog-800 hover:bg-fog-100'
                  }`}
                >
                  <span className="font-display text-[13px] font-medium">{r.label}</span>
                  <span className="text-[10px] text-fog-500">{r.hint}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

interface SidebarProps {
  sources: ApiSourceStates;
  conflictCount?: number;
  activeLayers: HabitatLayerId[];
  onToggleLayer: (layerId: HabitatLayerId) => void;
  selectedWorkCodes: WorkCodeFilterId[];
  onToggleWorkCode: (code: WorkCodeFilterId) => void;
  regionId: RegionId;
  dateWindowId: DateWindowId;
  /** How much of the chosen window is on the map; the note under the time window says when the cap cut it. */
  permitCoverage?: PermitCoverage | null;
  onRegionChange: (id: RegionId) => void;
  onDateWindowChange: (id: DateWindowId) => void;
  watch: WatchSettings;
  onWatchChange: (patch: Partial<WatchSettings>) => void;
  lastSyncedAt: number | null;
  onRefresh: () => void;
}

/** True when the window holds more notices than the map loaded. With no total from the server, a full cap is the signal. */
function isCut(c: PermitCoverage | null | undefined): c is PermitCoverage {
  if (!c) return false;
  return c.total != null ? c.total > c.shown : c.shown >= PERMIT_CAP;
}

export function Sidebar({
  sources,
  conflictCount = 0,
  activeLayers,
  onToggleLayer,
  selectedWorkCodes,
  onToggleWorkCode,
  regionId,
  dateWindowId,
  permitCoverage,
  onRegionChange,
  onDateWindowChange,
  watch,
  onWatchChange,
  lastSyncedAt,
  onRefresh,
}: SidebarProps) {
  // Below the large breakpoint the controls fold into a menu so the map keeps the width.
  const [menuOpen, setMenuOpen] = useState(false);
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
  return (
    <aside className="relative z-20 flex w-full shrink-0 flex-col overflow-hidden border-b border-fog-200 bg-white/85 text-fog-800 shadow-float backdrop-blur-md lg:h-full lg:w-62 lg:border-b-0 lg:border-r">
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2.5 border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-3.5 py-2 lg:py-3.5">
          <CumulusMark size={32} className="shrink-0 drop-shadow-[0_6px_14px_rgb(10_51_41/0.28)]" />
          <div className="min-w-0 leading-tight">
            <h1 className="font-display text-[21px] font-medium tracking-tight text-brand-900">Cumulus</h1>
            <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-brand-700">Impact atlas</p>
          </div>
          {conflictCount > 0 ? (
            <span
              className="ml-auto rounded-full bg-ember px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white shadow-sm"
              title={`${conflictCount} permits near protected habitat`}
            >
              {conflictCount}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Monitor area and filters"
            className={`${conflictCount > 0 ? '' : 'ml-auto'} rounded-lg border border-fog-300 p-1.5 text-fog-600 transition-colors hover:bg-fog-100 lg:hidden`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>

        <div className={`${menuOpen ? 'block max-h-[55vh]' : 'hidden'} custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5 lg:block lg:max-h-none`}>
          <div>
            <p className={SECTION_TITLE}>Monitor</p>
            <RegionPicker regionId={regionId} onRegionChange={onRegionChange} />
          </div>

          <div>
            <p className={SECTION_TITLE}>Time window</p>
            <div className="grid grid-cols-4 gap-1">
              {DATE_WINDOWS.map((d) => {
                const active = dateWindowId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onDateWindowChange(d.id)}
                    aria-pressed={active}
                    className={`whitespace-nowrap rounded-md border px-0.5 py-1.5 font-display text-[11.5px] font-medium tracking-tight transition-colors ${
                      active ? 'border-brand-700 bg-brand-700 text-white' : 'border-fog-300 bg-white/70 text-fog-600 hover:bg-fog-100'
                    }`}
                  >
                    {d.label.replace('Last ', '')}
                  </button>
                );
              })}
            </div>
            {isCut(permitCoverage) ? (
              <p role="status" className="mt-1.5 text-[11px] leading-snug text-fog-600">
                {permitCoverage.total != null
                  ? `Showing the newest ${permitCoverage.shown.toLocaleString()} of ${permitCoverage.total.toLocaleString()} notices in this window.`
                  : `Showing the newest ${permitCoverage.shown.toLocaleString()} notices; the window may hold more.`}{' '}
                Pick a smaller area or a shorter window to see them all.
              </p>
            ) : null}
          </div>

          <details className="group" open>
            <summary className="flex cursor-pointer list-none items-center gap-1.5 font-display text-[14px] font-medium tracking-tight text-fog-800 hover:text-brand-700">
              <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
              Filters
            </summary>
            <div className="mt-3 space-y-4">
              <div>
                <p className={SECTION_TITLE}>Protected habitats</p>
                <ul className="space-y-0.5">
                  {HABITAT_LAYERS.map((layer) => (
                    <CheckRow
                      key={layer.id}
                      checked={activeLayers.includes(layer.id)}
                      onChange={() => onToggleLayer(layer.id)}
                      label={layer.label}
                      title={layer.hint}
                    />
                  ))}
                </ul>
              </div>

              <div>
                <p className={SECTION_TITLE}>Felling type</p>
                <ul className="space-y-0.5">
                  {ALL_WORK_CODE_FILTERS.map((code) => {
                    const { name, sub } = fellingName(code);
                    return (
                      <CheckRow
                        key={code}
                        checked={selectedWorkCodes.includes(code)}
                        onChange={() => onToggleWorkCode(code)}
                        label={name}
                        sub={sub}
                        swatch={code === OTHER_WORK_CODE ? UNKNOWN_WORK_CODE_COLORS.fill : WORK_CODE_MAP_COLORS[code].fill}
                      />
                    );
                  })}
                </ul>
              </div>

              <div className="rounded-lg border border-fog-200 bg-fog-50/80 p-2.5">
                <div className="mb-2 flex items-center justify-between gap-1">
                  <p className="font-display text-[14px] font-medium tracking-tight text-fog-800">Watch</p>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !watch.enabled;
                      if (next && 'Notification' in window && Notification.permission === 'default') {
                        void Notification.requestPermission();
                      }
                      onWatchChange({ enabled: next });
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      watch.enabled ? 'bg-brand-100 text-brand-800' : 'bg-fog-100 text-fog-600'
                    }`}
                  >
                    {watch.enabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                    {watch.enabled ? 'On' : 'Off'}
                  </button>
                </div>
                {watch.enabled ? (
                  <div className="mb-2 flex flex-wrap gap-1">
                    {[5, 15, 30, 60].map((mins) => {
                      const active = watch.pollMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onWatchChange({ pollMinutes: mins })}
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${
                            active ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-fog-300 text-fog-600'
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={onRefresh}
                  className="w-full rounded-md border border-brand-700 bg-brand-700 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-600"
                >
                  {lastSyncedAt ? 'Refresh' : 'Syncing…'}
                  {lastSyncedAt
                    ? ` · ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ''}
                </button>
              </div>
            </div>
          </details>
        </div>

        <div className={`${menuOpen ? 'flex' : 'hidden'} items-center gap-1.5 border-t border-fog-200 px-3.5 py-2 text-[10px] text-fog-500 lg:flex`}>
          <StatusIcon status={overallStatus} />
          <span>{statusLabel(overallStatus)}</span>
          <a
            href="/help/"
            className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-50 hover:text-brand-800"
          >
            <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
            How it works
          </a>
        </div>
      </div>
    </aside>
  );
}
