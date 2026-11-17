import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Loader2,
  RefreshCw,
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
import { Section } from '../ui/Section';
import { NordicForest } from '../brand/NordicForest';

const REGION_OPTIONS = Object.values(REGION_PRESETS);

/** "Lageraie (Clear-cutting)" → the English name; the Estonian one goes in the hover title. */
function fellingName(code: WorkCodeFilterId): { name: string; et: string } {
  if (code === OTHER_WORK_CODE) return { name: 'Other or unknown', et: 'Notices without a felling type' };
  const m = /^(.*?) \((.*)\)$/.exec(WORK_TYPE_LABELS[code]);
  return m ? { name: m[2], et: m[1] } : { name: WORK_TYPE_LABELS[code], et: '' };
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
      return 'Live data';
    case 'fallback':
      return 'Demo data';
    case 'error':
      return 'Unavailable';
  }
}

/** One checkable row: a custom box (green when ticked), an optional colour dot, the full name, an optional small line. */
function CheckRow({
  checked,
  onChange,
  label,
  swatch,
  title,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  swatch?: string;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <li title={title}>
      <label className={`flex items-center gap-2 rounded-md px-1 py-1 transition-colors ${disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-fog-100/80'}`}>
        <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} className="peer sr-only" />
        <span
          aria-hidden
          className={`grid h-4 w-4 shrink-0 place-items-center rounded border transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 ${
            checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-fog-300 bg-white'
          }`}
        >
          {checked ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : null}
        </span>
        {swatch ? <i aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm border border-black/15" style={{ background: swatch }} /> : null}
        <span className="min-w-0 text-small text-fog-800">{label}</span>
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
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-fog-300 bg-white px-2.5 py-2 text-left text-small text-fog-900 shadow-sm outline-none hover:border-brand-400 focus:border-brand-500"
      >
        <span className="min-w-0 truncate">
          <span className="font-display text-body font-medium">{current.label}</span>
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

export interface SidebarProps {
  sources: ApiSourceStates;
  conflictCount?: number;
  activeLayers: HabitatLayerId[];
  onToggleLayer: (layerId: HabitatLayerId) => void;
  selectedWorkCodes: WorkCodeFilterId[];
  onToggleWorkCode: (code: WorkCodeFilterId) => void;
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
  /** The permit open in the right panel, if any: area and time are then locked until the user goes back. */
  focusPermitId?: string | null;
  onBack?: () => void;
}

/** True only when the map cap really cut the window (the server holds more than the map could load). */
function isCut(c: PermitCoverage | null | undefined): c is PermitCoverage {
  if (!c) return false;
  return c.shown >= PERMIT_CAP && (c.total == null || c.total > c.shown);
}

const count = (n: number, of: number, all: string) => (n === of ? all : `${n} of ${of}`);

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
  focusPermitId = null,
  onBack,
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
  const region = REGION_PRESETS[regionId];
  const window_ = DATE_WINDOWS.find((d) => d.id === dateWindowId);
  const locked = focusPermitId != null;
  const loaded = permitCoverage?.shown;

  return (
    <aside className="relative z-20 flex w-full shrink-0 flex-col overflow-hidden border-b border-fog-200 bg-white/85 text-fog-800 shadow-float backdrop-blur-md lg:h-full lg:w-62 lg:border-b-0 lg:border-r">
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2.5 border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-3.5 py-2 lg:py-3.5">
          <CumulusMark size={32} className="shrink-0 drop-shadow-[0_6px_14px_rgb(10_51_41/0.28)]" />
          <div className="min-w-0 leading-tight">
            <h1 className="font-display text-title font-medium text-brand-900">Cumulus</h1>
            <p className="truncate eyebrow text-brand-700">Impact atlas</p>
          </div>
          {locked ? null : (
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label="Area and filters"
              className="ml-auto rounded-lg border border-fog-300 p-1.5 text-fog-600 transition-colors hover:bg-fog-100 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className={`${menuOpen ? 'block max-h-[55vh]' : 'hidden'} custom-scrollbar min-h-0 flex-1 overflow-y-auto lg:block lg:max-h-none`}>
          {/* With a permit open the filters would change nothing you can see, so they step aside entirely. */}
          {locked ? (
            <div className="px-3.5 py-3">
              <p className="eyebrow text-fog-500">Viewing</p>
              <p className="mt-0.5 font-display text-heading font-medium text-fog-900">Permit {focusPermitId}</p>
              <p className="mt-2 text-small text-fog-600">
                Its details are in the panel on the right. The filters are for browsing all notices.
              </p>
              <button
                type="button"
                onClick={onBack}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brand-700 bg-brand-700 px-3 py-1.5 text-small font-semibold text-white transition-colors hover:bg-brand-600"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to all notices
              </button>
            </div>
          ) : (
          <>

          {/* What is loaded. Locked while a permit is open, so changing it can never close the permit by surprise. */}
          <Section
            id="side-scope"
            title="Area and time"
            summary={`${region.label} · ${window_?.label.replace('Last ', '') ?? ''}${loaded != null ? ` · ${loaded.toLocaleString()} notices` : ''}`}
            defaultOpen
          >
            <div className="space-y-2">
              <RegionPicker regionId={regionId} onRegionChange={onRegionChange} />
              <div className="grid grid-cols-4 gap-1">
                {DATE_WINDOWS.map((d) => {
                  const active = dateWindowId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onDateWindowChange(d.id)}
                      aria-pressed={active}
                      className={`whitespace-nowrap rounded-md border px-0.5 py-1.5 text-small font-medium transition-colors ${
                        active ? 'border-brand-700 bg-brand-700 text-white' : 'border-fog-300 bg-white/70 text-fog-600 hover:bg-fog-100'
                      }`}
                    >
                      {d.label.replace('Last ', '')}
                    </button>
                  );
                })}
              </div>
            </div>
            {isCut(permitCoverage) ? (
              <p role="status" className="mt-2 text-caption text-fog-600">
                The map holds the newest {permitCoverage.shown.toLocaleString()}
                {permitCoverage.total != null ? ` of ${permitCoverage.total.toLocaleString()}` : ''} notices. Choose a
                smaller area to see them all.
              </p>
            ) : null}
          </Section>

          <Section
            id="side-types"
            title="Felling types"
            summary={count(selectedWorkCodes.length, ALL_WORK_CODE_FILTERS.length, 'All types shown')}
          >
            <ul className="space-y-0.5">
              {ALL_WORK_CODE_FILTERS.map((code) => {
                const { name, et } = fellingName(code);
                const checked = selectedWorkCodes.includes(code);
                const last = checked && selectedWorkCodes.length === 1;
                return (
                  <CheckRow
                    key={code}
                    checked={checked}
                    onChange={() => onToggleWorkCode(code)}
                    label={name}
                    title={last ? 'At least one type stays on' : et}
                    disabled={last}
                    swatch={code === OTHER_WORK_CODE ? UNKNOWN_WORK_CODE_COLORS.fill : WORK_CODE_MAP_COLORS[code].fill}
                  />
                );
              })}
            </ul>
          </Section>

          <Section
            id="side-habitats"
            title="Protected areas"
            summary={`${count(activeLayers.length, HABITAT_LAYERS.length, 'All')} count as conflicts`}
          >
            <ul className="space-y-0.5">
              {HABITAT_LAYERS.map((layer) => {
                const checked = activeLayers.includes(layer.id);
                const last = checked && activeLayers.length === 1;
                return (
                  <CheckRow
                    key={layer.id}
                    checked={checked}
                    onChange={() => onToggleLayer(layer.id)}
                    label={layer.label}
                    title={last ? 'At least one type stays on' : layer.hint}
                    disabled={last}
                  />
                );
              })}
            </ul>
            <p className="mt-2 text-caption text-fog-500">
              Unticked areas are hidden and do not count as conflicts.
            </p>
          </Section>
          </>
          )}
        </div>

        <div className={`${menuOpen ? 'flex' : 'hidden'} items-center gap-1 border-t border-fog-200 px-3 py-2 text-caption text-fog-500 lg:flex`}>
          <StatusIcon status={overallStatus} />
          <span className="mr-auto">{statusLabel(overallStatus)}</span>
          {conflictCount > 0 ? (
            <span className="rounded-full bg-ember/10 px-1.5 py-0.5 font-semibold tabular-nums text-ember" title="Notices in the loaded window that touch a protected area">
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
            className={`rounded p-1 ${watch.enabled ? 'text-brand-700' : 'text-fog-400'} hover:bg-fog-100`}
          >
            {watch.enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title={lastSyncedAt ? `Refresh (last ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : 'Syncing…'}
            className="rounded p-1 text-fog-500 hover:bg-fog-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <a
            href="/help/"
            title="How it works"
            className="rounded p-1 text-brand-700 hover:bg-brand-50"
          >
            <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">How it works</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
