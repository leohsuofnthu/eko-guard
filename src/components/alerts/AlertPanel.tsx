import { Loader2, Shield } from 'lucide-react';

import type { Alert } from '../../types';
import { AlertCard } from './AlertCard';

interface AlertPanelProps {
  alerts: Alert[];
  loading: boolean;
  focusedPermitId: string | null;
  onFocusAlert: (permitId: string) => void;
  onReviewDraft: (permitId: string) => void;
}

export function AlertPanel({
  alerts,
  loading,
  focusedPermitId,
  onFocusAlert,
  onReviewDraft,
}: AlertPanelProps) {
  return (
    <div className="z-10 flex h-full w-[300px] shrink-0 flex-col border-l border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
          <Shield className="h-4 w-4 text-brand-600" />
          What to check
          {!loading && alerts.length > 0 ? (
            <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
              {alerts.length}
            </span>
          ) : null}
        </h3>
        <span className="text-[10px] font-medium text-gray-500">Recent</span>
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-2.5">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-gray-500">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            <p className="text-xs">Running audit…</p>
          </div>
        ) : alerts.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-gray-500">No alerts in view</p>
        ) : (
          alerts.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              selected={focusedPermitId === alert.id}
              onFocus={onFocusAlert}
              onReviewDraft={onReviewDraft}
            />
          ))
        )}
      </div>
    </div>
  );
}
