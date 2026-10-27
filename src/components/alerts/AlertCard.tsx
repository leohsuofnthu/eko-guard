import { AlertTriangle, CheckCircle2 } from 'lucide-react';

import { HABITAT_LAYER_BY_ID } from '../../config/habitatLayers';
import type { Alert } from '../../types';

interface AlertCardProps {
  alert: Alert;
  selected?: boolean;
  onFocus: (permitId: string) => void;
}

export function AlertCard({ alert, selected = false, onFocus }: AlertCardProps) {
  const isCritical = alert.severity === 'critical';

  const place =
    alert.conflictZoneName ||
    alert.conflictLayers?.map((id) => HABITAT_LAYER_BY_ID[id]?.label ?? id).join(', ') ||
    alert.description;

  return (
    <button
      type="button"
      onClick={() => onFocus(alert.id)}
      aria-pressed={selected}
      className={`flex w-full items-center gap-1.5 rounded-lg border p-2.5 text-left transition-colors ${
        selected
          ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-500/40'
          : 'border-gray-200 bg-white hover:border-gray-300'
      }`}
    >
      {isCritical ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-500" />
      )}
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-900">
        {isCritical ? `Near ${place}` : 'No habitat overlap'}
      </span>
      {alert.area ? (
        <span className="shrink-0 text-[11px] tabular-nums text-gray-500">{alert.area}</span>
      ) : null}
    </button>
  );
}
