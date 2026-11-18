import { ArrowLeft, Loader2, Shield } from 'lucide-react';
import { useState } from 'react';

import type { AreaReport } from '../../services/areaReport';
import type { RankFeed } from '../../services/rankFeed';
import { NordicForest } from '../brand/NordicForest';
import { AreasList } from './AreasList';
import { LookFirstList, type SharedFilters } from './LookFirstList';

interface AlertPanelProps {
  focusedPermitId: string | null;
  onFocusAlert: (permitId: string) => void;
  /** The ranked list from `ingest feed`. */
  feed?: RankFeed | null;
  /** The area report from `ingest areas`; without it there is no "Browse by protected area". */
  areas?: AreaReport | null;
  shared: SharedFilters;
  /** Phones show either the list or the map; true while the map is showing. */
  phoneHidden?: boolean;
}

/** The right-hand panel: one ranked list. The area report opens from a link at its end and has a way back. */
export function AlertPanel({ focusedPermitId, onFocusAlert, feed, areas, shared, phoneHidden = false }: AlertPanelProps) {
  const [showAreas, setShowAreas] = useState(false);
  const inAreas = showAreas && areas != null;

  return (
    <div data-tour="list" className={`relative z-10 ${phoneHidden ? 'hidden lg:flex' : 'flex'} min-h-0 w-full flex-1 lg:flex-none flex-col overflow-hidden border-t border-fog-200 bg-white/85 shadow-float backdrop-blur-md lg:h-full lg:w-[304px] lg:border-l lg:border-t-0`}>
      <NordicForest className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-2/5 w-full lg:block" />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-4 py-3">
          {inAreas ? (
            <button
              type="button"
              onClick={() => setShowAreas(false)}
              className="mb-1 inline-flex items-center gap-1 text-small font-semibold text-brand-700 hover:text-brand-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> What to check
            </button>
          ) : null}
          <h3 className="flex items-center gap-2 font-display text-title font-medium text-fog-900">
            <Shield className="h-4 w-4 text-brand-600" />
            {inAreas ? 'Protected areas' : 'What to check'}
          </h3>
          <p className="mt-0.5 text-small text-fog-500">
            {inAreas ? 'How much of each area is under notices, and what is new.' : 'Open to challenge across Estonia, best first.'}
          </p>
        </div>

        {inAreas ? (
          <AreasList report={areas} focusedPermitId={focusedPermitId} onFocus={onFocusAlert} />
        ) : feed ? (
          <LookFirstList
            feed={feed}
            focusedPermitId={focusedPermitId}
            onFocus={onFocusAlert}
            shared={shared}
            onShowAreas={areas ? () => setShowAreas(true) : undefined}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center gap-2 text-small text-fog-500">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> Loading the list…
          </div>
        )}
      </div>
    </div>
  );
}
