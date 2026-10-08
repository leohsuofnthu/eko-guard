import { AlertTriangle, Bot, CheckCircle2 } from 'lucide-react';
import { useMemo } from 'react';

import { analyzeLegalRisk } from '../../services/legalAgent';
import type { Alert, PermitProperties } from '../../types';
import { EvidencePanels } from './EvidencePanels';

interface AlertCardProps {
  alert: Alert;
  selected?: boolean;
  onFocus: (permitId: string) => void;
  onReviewDraft: (permitId: string) => void;
}

export function AlertCard({
  alert,
  selected = false,
  onFocus,
  onReviewDraft,
}: AlertCardProps) {
  const isCritical = alert.severity === 'critical';

  const brief = useMemo(() => {
    if (!selected || !isCritical) return null;
    const permit = {
      id: alert.id,
      status: 'conflict' as const,
      type: alert.type ?? '',
      area: alert.area ?? '',
      applicant: '',
      conflictLayers: alert.conflictLayers,
      conflictZoneName: alert.conflictZoneName,
      overlapPercent: alert.overlapPercent,
      reason: alert.reason,
      decision: alert.decision,
      cadastralNr: alert.cadastralNr,
      ownership: alert.ownership,
    } satisfies PermitProperties;
    return analyzeLegalRisk(permit);
  }, [selected, isCritical, alert]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onFocus(alert.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onFocus(alert.id);
        }
      }}
      className={`cursor-pointer rounded-lg border p-3 transition-all ${
        selected
          ? 'border-brand-600 bg-brand-50/50 ring-1 ring-brand-500/40'
          : isCritical
            ? 'border-red-200 bg-red-50/40 hover:border-red-300'
            : 'border-gray-200 bg-white hover:border-gray-300'
      }`}
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {isCritical ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-500" />
          )}
          <span className="truncate text-xs font-bold text-gray-900">{alert.id}</span>
        </div>
        {alert.harmScore != null && (
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
              (alert.harmScore ?? 0) >= 70
                ? 'bg-red-100 text-red-700'
                : (alert.harmScore ?? 0) >= 50
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-gray-100 text-gray-600'
            }`}
          >
            {alert.harmScore}
          </span>
        )}
      </div>

      <p className="line-clamp-2 text-[11px] leading-snug text-gray-600">
        {alert.description}
      </p>

      {selected && (
        <>
          <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-gray-100 pt-2 text-[10px] text-gray-600">
            {alert.type && (
              <>
                <dt className="text-gray-400">Type</dt>
                <dd className="truncate font-medium text-gray-800">{alert.type}</dd>
              </>
            )}
            {alert.area && (
              <>
                <dt className="text-gray-400">Area</dt>
                <dd>{alert.area}</dd>
              </>
            )}
            {alert.daysLeftToDispute != null && (
              <>
                <dt className="text-gray-400">Dispute</dt>
                <dd>
                  {alert.daysLeftToDispute > 0
                    ? `${alert.daysLeftToDispute}d left`
                    : 'Closed'}
                </dd>
              </>
            )}
            {alert.ownership && (
              <>
                <dt className="text-gray-400">Owner</dt>
                <dd className="capitalize">{alert.ownership}</dd>
              </>
            )}
            {alert.cadastralNr && (
              <>
                <dt className="text-gray-400">Cadastre</dt>
                <dd className="truncate">{alert.cadastralNr}</dd>
              </>
            )}
          </dl>

          {brief && (
            <div onClick={(e) => e.stopPropagation()}>
              <EvidencePanels
                compact
                brief={brief}
                conflictLayers={alert.conflictLayers}
                conflictZoneName={alert.conflictZoneName}
                overlapPercent={alert.overlapPercent}
                reason={alert.reason}
                decision={alert.decision}
              />
            </div>
          )}

          {isCritical && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReviewDraft(alert.id);
              }}
              disabled={brief?.confidence === 'blocked'}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Bot className="h-3.5 w-3.5" />
              {brief?.confidence === 'blocked' ? 'Draft blocked' : 'Legal draft'}
            </button>
          )}
        </>
      )}

      {!selected && isCritical && (
        <p className="mt-1.5 text-[10px] font-medium text-red-600/80">
          Click for details · draft
        </p>
      )}
    </div>
  );
}
