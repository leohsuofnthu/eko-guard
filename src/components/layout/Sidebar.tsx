import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  FileText,
  Filter,
  Leaf,
  ListChecks,
  Loader2,
  MapPin,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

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
import type {
  ApiSourceStates,
  ApiSourceStatus,
  HabitatLayerId,
} from '../../types';

const navItems = [
  { label: 'Live Spatial Engine', icon: MapPin, active: true },
  { label: 'Alert Queue', icon: ListChecks, active: false },
  { label: 'Rule Configuration', icon: Filter, active: false },
  { label: 'Draft History', icon: FileText, active: false },
];

const SPATIAL_RULES: {
  id: HabitatLayerId;
  short: string;
  label: string;
  hint: string;
}[] = [
  {
    id: 'birds',
    short: 'EOÜ',
    label: 'Bird areas',
    hint: 'Ornithological Society',
  },
  {
    id: 'peatlands',
    short: 'SOO',
    label: 'Peatlands',
    hint: 'Wetland / Peatland NGO',
  },
];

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
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-brand-700 bg-brand-800 px-3 py-2 text-left text-sm text-white outline-none hover:border-brand-500 focus:border-brand-500"
      >
        <span className="min-w-0 truncate">
          <span className="font-medium">{current.label}</span>
          <span className="text-brand-100"> — {current.hint}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-brand-100 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Monitor area"
          className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-brand-600 bg-brand-900 py-1 shadow-lg"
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
                  className={`flex w-full flex-col px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? 'bg-brand-600 text-white'
                      : 'bg-brand-900 text-white hover:bg-brand-800'
                  }`}
                >
                  <span className="font-medium">{r.label}</span>
                  <span className="text-[11px] text-brand-100">{r.hint}</span>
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
  return (
    <aside className="relative z-20 flex h-full w-72 flex-col bg-brand-900 text-white shadow-xl">
      <div className="flex items-center gap-3 border-b border-brand-700 p-6">
        <Leaf className="h-7 w-7 text-brand-500" />
        <h1 className="text-xl font-bold tracking-wide">EKO-Guard</h1>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-100">
            Monitor area
          </p>
          <RegionPicker regionId={regionId} onRegionChange={onRegionChange} />
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-100">
            Permit window
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DATE_WINDOWS.map((d) => {
              const active = dateWindowId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onDateWindowChange(d.id)}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-700 text-white'
                      : 'border-brand-700/60 bg-brand-900/40 text-brand-100 hover:opacity-100'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-100">
            Spatial rules
          </p>
          <div className="flex flex-col gap-2">
            {SPATIAL_RULES.map((rule) => {
              const active = activeLayers.includes(rule.id);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => onToggleLayer(rule.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-700'
                      : 'border-brand-700/60 bg-brand-900/40 opacity-70 hover:opacity-100'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                      active
                        ? 'bg-white text-brand-900'
                        : 'bg-brand-800 text-brand-100'
                    }`}
                  >
                    {rule.short}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{rule.label}</p>
                    <p className="text-[10px] text-brand-100">{rule.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-100">
            Felling type
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ALL_WORK_CODE_FILTERS.map((code) => {
              const active = selectedWorkCodes.includes(code);
              const label =
                code === OTHER_WORK_CODE
                  ? 'Other'
                  : WORK_TYPE_LABELS[code].split(' (')[0];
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
                  className={`rounded-lg border px-2 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-white/40 bg-brand-700 text-white'
                      : 'border-brand-700/60 bg-brand-900/40 text-brand-100 opacity-55 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-white/30"
                      style={{ backgroundColor: swatch }}
                      aria-hidden
                    />
                    {code}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] font-normal opacity-90">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
          {selectedWorkCodes.length === 0 ? (
            <p className="mt-2 text-[10px] text-amber-300">
              No types selected — showing all permits.
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-brand-700 bg-brand-800/50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">
              Watch alerts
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
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                watch.enabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-brand-900 text-brand-100'
              }`}
            >
              {watch.enabled ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              {watch.enabled ? 'On' : 'Off'}
            </button>
          </div>
          <p className="mb-3 text-[10px] leading-relaxed text-brand-100/90">
            Browser notify on new conflicts. Optional webhook for Zapier / Make /
            n8n.
          </p>
          <label className="mb-1 block text-[10px] text-brand-100">Poll every</label>
          <div className="mb-2 grid grid-cols-2 gap-1.5">
            {[5, 15, 30, 60].map((mins) => {
              const active = watch.pollMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  disabled={!watch.enabled}
                  onClick={() => onWatchChange({ pollMinutes: mins })}
                  className={`rounded-md border px-2 py-1.5 text-xs disabled:opacity-50 ${
                    active
                      ? 'border-brand-500 bg-brand-700 text-white'
                      : 'border-brand-700 bg-brand-900 text-brand-100'
                  }`}
                >
                  {mins} min
                </button>
              );
            })}
          </div>
          <label className="mb-1 block text-[10px] text-brand-100">Webhook URL</label>
          <input
            type="url"
            placeholder="https://hooks.zapier.com/…"
            value={watch.webhookUrl}
            disabled={!watch.enabled}
            onChange={(e) => onWatchChange({ webhookUrl: e.target.value })}
            className="mb-2 w-full rounded-md border border-brand-700 bg-brand-900 px-2 py-1.5 text-xs placeholder:text-brand-100/40 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={onRefresh}
            className="w-full rounded-md border border-brand-600 bg-brand-700/80 px-2 py-1.5 text-xs font-medium hover:bg-brand-700"
          >
            {lastSyncedAt ? 'Refresh now' : 'Syncing…'}
            {lastSyncedAt
              ? ` · ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </button>
        </div>

        <nav className="space-y-2">
          {navItems.map(({ label, icon: Icon, active }) => (
            <a
              key={label}
              href="#"
              className={`flex items-center gap-3 rounded-lg px-4 py-3 font-medium transition-colors ${
                active
                  ? 'bg-brand-700 text-white'
                  : 'text-brand-50 hover:bg-brand-700/50'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {label}
              {label === 'Alert Queue' && conflictCount > 0 && (
                <span className="ml-auto rounded-full bg-red-500 px-2 py-1 text-xs font-bold text-white shadow-sm">
                  {conflictCount} New
                </span>
              )}
            </a>
          ))}
        </nav>
      </div>

      <div className="border-t border-brand-700 bg-brand-900/50 p-5">
        <h4 className="mb-3 text-xs font-semibold uppercase text-brand-100">
          API Data Sources
        </h4>
        <ul className="space-y-2 text-xs text-gray-300">
          <li
            className="flex items-center gap-2"
            title={`Metsaregister WFS — ${statusLabel(sources.metsaregister)}`}
          >
            <StatusIcon status={sources.metsaregister} />
            <span className="flex-1">Metsaregister (Permits)</span>
            <span className="text-[10px] text-brand-100">
              {statusLabel(sources.metsaregister)}
            </span>
          </li>
          <li
            className="flex items-center gap-2"
            title={`EELIS WFS — ${statusLabel(sources.eelis)}`}
          >
            <StatusIcon status={sources.eelis} />
            <span className="flex-1">EELIS (Protected Habitats)</span>
            <span className="text-[10px] text-brand-100">
              {statusLabel(sources.eelis)}
            </span>
          </li>
        </ul>
      </div>
    </aside>
  );
}
