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
      className={`group relative flex w-full items-center gap-2 overflow-hidden rounded-xl border py-2.5 pl-3.5 pr-3 text-left transition-all duration-200 ${
        selected
          ? 'border-brand-500 bg-brand-50 shadow-card'
          : 'border-fog-200 bg-white hover:-translate-y-px hover:border-fog-300 hover:shadow-card'
      }`}
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1 transition-colors ${isCritical ? 'bg-ember' : 'bg-brand-300'}`}
      />
      {isCritical ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-ember" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sage" />
      )}
      <span className="line-clamp-2 min-w-0 flex-1 text-[12.5px] font-semibold leading-tight text-fog-800">
        {isCritical ? `Near ${place}` : 'No habitat overlap'}
      </span>
      {isCritical && alert.daysLeftToDispute != null ? (
        <span
          title="Days left to challenge this approval"
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
            alert.daysLeftToDispute <= 0
              ? 'bg-fog-100 text-fog-500'
              : alert.daysLeftToDispute <= 7
                ? 'bg-[#fdece8] text-[#9c2d17]'
                : 'bg-[#fdf3e0] text-[#80540a]'
          }`}
        >
          {alert.daysLeftToDispute <= 0 ? 'closed' : `${alert.daysLeftToDispute}d`}
        </span>
      ) : null}
      {alert.area ? (
        <span className="shrink-0 rounded-full bg-fog-100 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-fog-600">{alert.area}</span>
      ) : null}
    </button>
  );
}
