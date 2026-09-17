import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Filter,
  Leaf,
  ListChecks,
  Loader2,
  MapPin,
} from 'lucide-react';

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

function StatusIcon({ status }: { status: ApiSourceStatus }) {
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
    case 'loading':
      return 'Connecting…';
    case 'live':
      return 'Live WFS';
    case 'fallback':
      return 'Mock fallback';
    case 'error':
      return 'Unavailable';
  }
}

interface SidebarProps {
  sources: ApiSourceStates;
  conflictCount?: number;
  activeLayers: HabitatLayerId[];
  onToggleLayer: (layerId: HabitatLayerId) => void;
}

export function Sidebar({
  sources,
  conflictCount = 0,
  activeLayers,
  onToggleLayer,
}: SidebarProps) {
  return (
    <aside className="relative z-20 flex h-full w-64 flex-col bg-brand-900 text-white shadow-xl">
      <div className="flex items-center gap-3 border-b border-brand-700 p-6">
        <Leaf className="h-7 w-7 text-brand-500" />
        <h1 className="text-xl font-bold tracking-wide">EKO-Guard</h1>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-100">
            Spatial rules
          </p>
          <p className="mb-3 text-[10px] leading-relaxed text-brand-100/90">
            Toggle NGO layers to filter habitats and conflict alerts.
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
      </div>

      <nav className="flex-1 space-y-2 px-4 py-4">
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
