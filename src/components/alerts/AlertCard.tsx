import { AlertTriangle, Bot, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';

import type { Alert } from '../../types';

interface AlertCardProps {
  alert: Alert;
  selected?: boolean;
  onFocus: (permitId: string) => void;
  onReviewDraft: (permitId: string) => void;
}

function truncate(text: string, max = 180): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

export function AlertCard({
  alert,
  selected = false,
  onFocus,
  onReviewDraft,
}: AlertCardProps) {
  const isCritical = alert.severity === 'critical';
  const [showFullReason, setShowFullReason] = useState(false);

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
      className={`cursor-pointer rounded-xl border p-5 shadow-sm transition-all hover:shadow-md ${
        selected
          ? 'border-brand-600 bg-brand-50/40 ring-2 ring-brand-500/30'
          : isCritical
            ? 'border-red-200 bg-red-50/50'
            : 'border-gray-200 bg-white'
      }`}
    >
      <div className="mb-3 flex items-start justify-between">
        <div className="flex items-center gap-3">
          {isCritical ? (
            <AlertTriangle className="h-5 w-5 text-red-500" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-green-500" />
          )}
          <span className="text-sm font-bold text-gray-900">{alert.id}</span>
        </div>
        <span className="text-xs font-medium text-gray-500">{alert.time}</span>
      </div>

      <h4 className="mb-1 text-sm font-bold text-gray-800">{alert.title}</h4>
      <p className="text-[13px] leading-relaxed text-gray-600">{alert.description}</p>

      {(alert.type ||
        alert.area ||
        alert.decision ||
        alert.approvedAt ||
        alert.harmScore != null ||
        alert.patternScore != null) && (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-gray-600">
          {alert.harmScore != null && (
            <>
              <dt className="font-semibold text-gray-500">Rule harm</dt>
              <dd className="font-bold text-gray-900">
                {alert.harmScore}/100
                {alert.harmLevel ? ` · ${alert.harmLevel}` : ''}
              </dd>
            </>
          )}
          {alert.patternScore != null && (
            <>
              <dt className="font-semibold text-gray-500">Area pattern</dt>
              <dd className="font-semibold text-gray-800">
                {alert.patternScore}/100
                {alert.patternLevel ? ` · ${alert.patternLevel}` : ''}
              </dd>
            </>
          )}
          {alert.nearbyPermitCount != null && alert.nearbyPermitCount > 0 && (
            <>
              <dt className="font-semibold text-gray-500">Nearby permits</dt>
              <dd>{alert.nearbyPermitCount} within 3 km</dd>
            </>
          )}
          {alert.daysLeftToDispute != null && (
            <>
              <dt className="font-semibold text-gray-500">Dispute window</dt>
              <dd>
                {alert.daysLeftToDispute > 0
                  ? `${alert.daysLeftToDispute}d left`
                  : 'Likely closed'}
              </dd>
            </>
          )}
          {alert.ownership && (
            <>
              <dt className="font-semibold text-gray-500">Ownership</dt>
              <dd className="capitalize">{alert.ownership}</dd>
            </>
          )}
          {alert.type && (
            <>
              <dt className="font-semibold text-gray-500">Type</dt>
              <dd>{alert.type}</dd>
            </>
          )}
          {alert.area && (
            <>
              <dt className="font-semibold text-gray-500">Area</dt>
              <dd>{alert.area}</dd>
            </>
          )}
          {alert.volumeM3 != null && (
            <>
              <dt className="font-semibold text-gray-500">Volume</dt>
              <dd>{alert.volumeM3} m³</dd>
            </>
          )}
          {alert.decision && (
            <>
              <dt className="font-semibold text-gray-500">Decision</dt>
              <dd>{alert.decision}</dd>
            </>
          )}
          {alert.approvedAt && (
            <>
              <dt className="font-semibold text-gray-500">Approved</dt>
              <dd>{alert.approvedAt}</dd>
            </>
          )}
          {alert.cadastralNr && (
            <>
              <dt className="font-semibold text-gray-500">Cadastral</dt>
              <dd>{alert.cadastralNr}</dd>
            </>
          )}
        </dl>
      )}

      {alert.reason && (
        <div className="mt-3 rounded-lg border border-gray-200 bg-white/80 p-3">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
            Decision reason
          </p>
          <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-gray-700">
            {showFullReason ? alert.reason : truncate(alert.reason)}
          </p>
          {alert.reason.length > 180 && (
            <button
              type="button"
              className="mt-1 text-[11px] font-semibold text-brand-700 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setShowFullReason((v) => !v);
              }}
            >
              {showFullReason ? 'Show less' : 'Show full reason'}
            </button>
          )}
        </div>
      )}

      {isCritical && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReviewDraft(alert.id);
          }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm transition-all hover:border-red-300 hover:bg-red-50"
        >
          <Bot className="h-4 w-4" />
          Review risk + legal draft
        </button>
      )}
    </div>
  );
}
