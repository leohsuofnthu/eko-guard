import { Loader2, Shield } from 'lucide-react';
import type { CSSProperties } from 'react';

import type { Alert } from '../../types';
import { AlertCard } from './AlertCard';

interface AlertPanelProps {
  alerts: Alert[];
  loading: boolean;
  focusedPermitId: string | null;
  onFocusAlert: (permitId: string) => void;
}

export function AlertPanel({
  alerts,
  loading,
  focusedPermitId,
  onFocusAlert,
}: AlertPanelProps) {
  return (
    <div className="z-10 flex h-[46%] min-h-0 w-full shrink-0 flex-col border-t border-fog-200 bg-white shadow-[0_-12px_32px_-24px_rgb(10_51_41/0.5)] lg:h-full lg:w-[340px] lg:border-l lg:border-t-0 lg:shadow-[-12px_0_32px_-24px_rgb(10_51_41/0.5)]">
      <div className="border-b border-fog-200/80 bg-gradient-to-b from-brand-50/70 to-white px-4 py-3.5">
        <h3 className="flex items-center gap-2 font-display text-[19px] font-medium leading-tight tracking-tight text-fog-900">
          <Shield className="h-4 w-4 text-brand-600" />
          What to check
          {!loading && alerts.length > 0 ? (
            <span className="rounded-full bg-fog-100 px-2 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-fog-600">
              {alerts.length}
            </span>
          ) : null}
        </h3>
        <p className="mt-0.5 text-[11.5px] text-fog-500">Permits near protected habitat. Pick one to see what surrounds it.</p>
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-fog-500">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            <p className="text-xs">Running audit…</p>
          </div>
        ) : alerts.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-fog-500">No alerts in view</p>
        ) : (
          alerts.map((alert, i) => (
            <div key={alert.id} className="rise" style={{ '--i': Math.min(i, 10) } as CSSProperties}>
              <AlertCard alert={alert} selected={focusedPermitId === alert.id} onFocus={onFocusAlert} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
