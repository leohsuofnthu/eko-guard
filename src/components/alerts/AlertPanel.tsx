import { ChevronRight, Loader2, Shield } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';

import type { AreaReport } from '../../services/areaReport';
import type { RankFeed } from '../../services/rankFeed';
import { triage, type TriageBucket } from '../../services/triage';
import type { Alert } from '../../types';
import { NordicForest } from '../brand/NordicForest';
import { AlertCard } from './AlertCard';
import { AreasList } from './AreasList';
import { LookFirstList } from './LookFirstList';

interface AlertPanelProps {
  alerts: Alert[];
  loading: boolean;
  focusedPermitId: string | null;
  onFocusAlert: (permitId: string) => void;
  /** The ranked list from `ingest feed`. Without it the panel shows the habitat list alone, as before. */
  feed?: RankFeed | null;
  /** The area report from `ingest areas`. Without it there is no Areas tab. */
  areas?: AreaReport | null;
}

type Tab = 'first' | 'areas' | 'habitat';

const DOT: Record<TriageBucket, string> = {
  urgent: 'bg-ember',
  open: 'bg-sun',
  closed: 'bg-fog-400',
  clear: 'bg-sage',
};

/** The two groups that still matter stay open; closed and clear ones fold away. */
const OPEN_BY_DEFAULT: TriageBucket[] = ['urgent', 'open'];

export function AlertPanel({
  alerts,
  loading,
  focusedPermitId,
  onFocusAlert,
  feed,
  areas,
}: AlertPanelProps) {
  const [tab, setTab] = useState<Tab | null>(null);
  const active: Tab = tab ?? (feed ? 'first' : 'habitat');
  const showFirst = active === 'first' && feed != null;
  const showAreas = active === 'areas' && areas != null;
  const tabs: [Tab, string][] = [
    ...(feed ? ([['first', 'Look first']] as [Tab, string][]) : []),
    ...(areas ? ([['areas', 'Areas']] as [Tab, string][]) : []),
    ['habitat', 'Near habitat'],
  ];
  const groups = useMemo(() => triage(alerts), [alerts]);
  const queue = groups.filter((g) => g.bucket === 'urgent' || g.bucket === 'open').reduce((n, g) => n + g.alerts.length, 0);
  const urgent = groups.find((g) => g.bucket === 'urgent')?.alerts.length ?? 0;
  let index = 0;

  return (
    <div className="relative z-10 flex h-[46%] min-h-0 w-full shrink-0 flex-col overflow-hidden border-t border-fog-200 bg-white/85 shadow-float backdrop-blur-md lg:h-full lg:w-[304px] lg:border-l lg:border-t-0">
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-4 py-3.5">
          <h3 className="flex items-center gap-2 font-display text-title font-medium leading-tight">
            <Shield className="h-4 w-4 text-brand-600" />
            <span className="text-fog-900">What to check</span>
            {!loading && queue > 0 && !showFirst && !showAreas ? (
              <span className="rounded-full bg-fog-100 px-2 py-0.5 font-sans text-caption font-semibold tabular-nums text-fog-600">{queue}</span>
            ) : null}
          </h3>
          <p className="mt-0.5 text-small text-fog-500">
            {showFirst
              ? 'All of Estonia, open to challenge, best first. The map filters do not change this list.'
              : showAreas
              ? 'Designated areas across Estonia: how much is under notices, and what is new.'
              : loading
              ? 'Permits on protected habitat, soonest deadline first.'
              : queue === 0
                ? 'No permits on protected habitat with an open challenge window.'
                : `${urgent > 0 ? `${urgent} closing within a week. ` : ''}Soonest deadline first. Pick one to see what surrounds it.`}
          </p>
        </div>

        {tabs.length > 1 ? (
          <div role="tablist" aria-label="List" className="flex gap-1 border-b border-fog-200/80 bg-white/60 px-3 pt-1.5">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active === id}
                onClick={() => setTab(id)}
                className={`border-b-2 px-2.5 py-1.5 text-small font-medium transition-colors ${
                  active === id ? 'border-brand-700 text-brand-800' : 'border-transparent text-fog-500 hover:text-fog-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {showFirst && feed ? (
          <LookFirstList feed={feed} focusedPermitId={focusedPermitId} onFocus={onFocusAlert} />
        ) : showAreas && areas ? (
          <AreasList report={areas} focusedPermitId={focusedPermitId} onFocus={onFocusAlert} />
        ) : (
        <div className="custom-scrollbar flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-fog-500">
              <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              <p className="text-small">Running audit…</p>
            </div>
          ) : groups.length === 0 ? (
            <p className="px-2 py-8 text-center text-small text-fog-500">No alerts in view</p>
          ) : (
            groups.map((g) => (
              <details key={g.bucket} open={OPEN_BY_DEFAULT.includes(g.bucket)} className="group mb-3">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-fog-100/70">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fog-400 transition-transform duration-300 group-open:rotate-90" />
                  <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[g.bucket]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-fog-800">{g.title}</span>
                    <span className="block truncate text-caption text-fog-500">{g.hint}</span>
                  </span>
                  <span className="rounded-full bg-fog-100 px-2 py-0.5 text-caption font-semibold tabular-nums text-fog-600">{g.alerts.length}</span>
                </summary>
                <div className="mt-1.5 space-y-2">
                  {g.alerts.map((alert) => (
                    <div key={alert.id} className="rise" style={{ '--i': Math.min(index++, 10) } as CSSProperties}>
                      <AlertCard alert={alert} selected={focusedPermitId === alert.id} onFocus={onFocusAlert} />
                    </div>
                  ))}
                </div>
              </details>
            ))
          )}
        </div>
        )}
      </div>
    </div>
  );
}
