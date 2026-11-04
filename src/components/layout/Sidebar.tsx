import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { CumulusMark } from '../brand/CumulusMark';
import {
  DATE_WINDOWS,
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
import {
  HABITAT_LAYERS,
  type HabitatLayerDef,
} from '../../config/habitatLayers';
import type {
  ApiSourceStates,
  ApiSourceStatus,
  HabitatLayerId,
} from '../../types';

const SPATIAL_RULES: {
  id: HabitatLayerId;
  short: string;
  label: string;
  hint: string;
}[] = HABITAT_LAYERS.map((l: HabitatLayerDef) => ({
  id: l.id,
  short: l.short,
  label: l.label,
  hint: l.hint,
}));

const REGION_OPTIONS = Object.values(REGION_PRESETS);

function StatusIcon({ status }: { status: ApiSourceStatus }) {
  if (status === 'idle') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-brand-100/50" />;
  }
  if (status === 'loading') {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-100" />;
  }
  if (status === 'live') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-400" />;
  }
  if (status === 'fallback') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  }
  return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />;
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
        className="flex w-full items-center justify-between gap-2 rounded-md border border-brand-700 bg-brand-800 px-2 py-1.5 text-left text-xs text-white outline-none hover:border-brand-500 focus:border-brand-500"
      >
        <span className="min-w-0 truncate">
          <span className="font-medium">{current.label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-brand-100 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Monitor area"
          className="mt-1 max-h-48 overflow-y-auto rounded-md border border-brand-600 bg-brand-900 py-1 shadow-lg"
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
                    selected
                      ? 'bg-brand-600 text-white'
                      : 'bg-brand-900 text-white hover:bg-brand-800'
                  }`}
                >
                  <span className="font-medium">{r.label}</span>
                  <span className="text-[10px] text-brand-100">{r.hint}</span>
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
  onRegionChange: (id: RegionId) => void;
  onDateWindowChange: (id: DateWindowId) => void;
  watch: WatchSettings;
  onWatchChange: (patch: Partial<WatchSettings>) => void;
  lastSyncedAt: number | null;
  onRefresh: () => void;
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
    <aside className="relative z-20 flex w-full shrink-0 flex-col bg-gradient-to-b from-brand-900 via-brand-900 to-brand-950 text-white shadow-[0_4px_24px_-12px_rgb(6_34_25/0.6)] lg:h-full lg:w-60 lg:shadow-[4px_0_24px_-12px_rgb(6_34_25/0.6)]">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-3.5 py-2 lg:py-3">
        <CumulusMark size={32} className="shrink-0 drop-shadow-[0_6px_14px_rgb(0_0_0/0.35)]" />
        <div className="min-w-0 leading-tight">
          <h1 className="font-display text-[19px] font-medium tracking-tight">Cumulus</h1>
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-brand-300">Impact atlas</p>
        </div>
        {conflictCount > 0 ? (
          <span
            className="ml-auto rounded-full bg-ember px-1.5 py-0.5 text-[10px] font-bold tabular-nums shadow-sm"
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
          className={`${conflictCount > 0 ? '' : 'ml-auto'} rounded-lg border border-white/15 p-1.5 text-brand-100 transition-colors hover:bg-white/10 lg:hidden`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>

      <div className={`${menuOpen ? 'block max-h-[55vh]' : 'hidden'} min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 lg:block lg:max-h-none`}>
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-brand-100">
            Monitor
          </p>
          <RegionPicker regionId={regionId} onRegionChange={onRegionChange} />
        </div>

        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-brand-100">
            Window
          </p>
          <div className="flex flex-wrap gap-1">
            {DATE_WINDOWS.map((d) => {
              const active = dateWindowId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onDateWindowChange(d.id)}
                  className={`rounded-md border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-700 text-white'
                      : 'border-brand-700/60 text-brand-100 hover:bg-brand-800'
                  }`}
                >
                  {d.label.replace('Last ', '')}
                </button>
              );
            })}
          </div>
        </div>

        <details className="group">
          <summary className="cursor-pointer list-none text-[10px] font-semibold uppercase tracking-wider text-brand-100 hover:text-white">
            <span className="inline-flex items-center gap-1">
              <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
              Filters &amp; alerts
            </span>
          </summary>
          <div className="mt-3 space-y-3">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-brand-100">
            Habitats
          </p>
          <div className="flex flex-wrap gap-1">
            {SPATIAL_RULES.map((rule) => {
              const active = activeLayers.includes(rule.id);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => onToggleLayer(rule.id)}
                  aria-pressed={active}
                  title={rule.hint}
                  className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                    active
                      ? 'border-white/30 bg-brand-700 text-white'
                      : 'border-brand-700/60 text-brand-100/70 hover:opacity-100'
                  }`}
                >
                  {rule.short}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-brand-100">
            Felling
          </p>
          <div className="flex flex-wrap gap-1">
            {ALL_WORK_CODE_FILTERS.map((code) => {
              const active = selectedWorkCodes.includes(code);
              const swatch =
                code === OTHER_WORK_CODE
                  ? UNKNOWN_WORK_CODE_COLORS.fill
                  : WORK_CODE_MAP_COLORS[code].fill;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onToggleWorkCode(code)}
                  aria-pressed={active}
                  title={
                    code === OTHER_WORK_CODE
                      ? 'Unknown too_kood'
                      : WORK_TYPE_LABELS[code]
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-white/30 bg-brand-700 text-white'
                      : 'border-brand-700/60 text-brand-100/60'
                  }`}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-sm"
                    style={{ backgroundColor: swatch }}
                    aria-hidden
                  />
                  {code}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-brand-700/80 bg-brand-800/40 p-2">
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-100">
              Watch
            </p>
            <button
              type="button"
              onClick={() => {
                const next = !watch.enabled;
                if (
                  next &&
                  'Notification' in window &&
                  Notification.permission === 'default'
                ) {
                  void Notification.requestPermission();
                }
                onWatchChange({ enabled: next });
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                watch.enabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-brand-900 text-brand-100'
              }`}
            >
              {watch.enabled ? (
                <Bell className="h-3 w-3" />
              ) : (
                <BellOff className="h-3 w-3" />
              )}
              {watch.enabled ? 'On' : 'Off'}
            </button>
          </div>
          {watch.enabled ? (
            <div className="mb-1.5 flex flex-wrap gap-1">
              {[5, 15, 30, 60].map((mins) => {
                const active = watch.pollMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onWatchChange({ pollMinutes: mins })}
                    className={`rounded border px-1.5 py-0.5 text-[10px] ${
                      active
                        ? 'border-brand-500 bg-brand-700'
                        : 'border-brand-700 text-brand-100'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            className="w-full rounded border border-brand-600 bg-brand-700/70 px-2 py-1 text-[10px] font-medium hover:bg-brand-700"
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

      <div className={`${menuOpen ? 'flex' : 'hidden'} items-center gap-1.5 border-t border-brand-700 px-3 py-2 text-[10px] text-brand-100 lg:flex`}>
        <StatusIcon status={overallStatus} />
        <span>{statusLabel(overallStatus)}</span>
      </div>
    </aside>
  );
}
