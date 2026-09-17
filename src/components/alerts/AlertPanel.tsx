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
    <div className="z-10 flex h-full w-[400px] flex-col border-l border-gray-200 bg-white shadow-[-10px_0_20px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 p-5">
        <h3 className="flex items-center gap-2 font-bold text-gray-800">
          <Shield className="h-5 w-5 text-brand-600" />
          Actionable Alerts
        </h3>
        <span className="rounded-md bg-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700">
          Last 24h
        </span>
      </div>

      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-gray-500">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
            <p className="text-sm">Running spatial audit...</p>
          </div>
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
