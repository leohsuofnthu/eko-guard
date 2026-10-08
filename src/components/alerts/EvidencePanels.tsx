import { useState } from 'react';

import { HABITAT_LAYER_BY_ID } from '../../config/habitatLayers';
import type { LegalRiskBrief } from '../../services/legalAgent';
import {
  citizenConfidenceLabel,
  formatCitation,
} from '../../services/legalAgent';
import type { HabitatLayerId } from '../../types';

interface EvidencePanelsProps {
  brief: LegalRiskBrief;
  conflictLayers?: HabitatLayerId[];
  conflictZoneName?: string;
  overlapPercent?: number;
  reason?: string;
  decision?: string;
  compact?: boolean;
  /** When true, show Board reason + law refs expanded (modal). Default: collapsed. */
  showDetailsDefault?: boolean;
}

/**
 * Citizen-first evidence: what / why / next.
 * Expert streams (Board reason, §§) stay behind "More detail".
 */
export function EvidencePanels({
  brief,
  conflictLayers = [],
  conflictZoneName,
  overlapPercent,
  reason,
  decision,
  compact = false,
  showDetailsDefault = false,
}: EvidencePanelsProps) {
  const [showDetails, setShowDetails] = useState(showDetailsDefault);
  const layerLabels = conflictLayers
    .map((id) => HABITAT_LAYER_BY_ID[id]?.label ?? id)
    .join(', ');
  const conf = citizenConfidenceLabel(brief.confidence);

  const confStyle =
    brief.confidence === 'high'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : brief.confidence === 'medium'
        ? 'bg-amber-50 text-amber-900 border-amber-200'
        : 'bg-red-50 text-red-800 border-red-200';

  const body = compact
    ? 'text-[11px] leading-relaxed text-gray-700'
    : 'text-sm leading-relaxed text-gray-700';

  return (
    <div className={compact ? 'mt-2 space-y-2' : 'space-y-3'}>
      <div className={`rounded-md border px-2.5 py-1.5 text-[11px] ${confStyle}`}>
        <span className="font-semibold">{conf.label}</span>
        <span className="text-current/80"> — {conf.hint}</span>
      </div>

      <div>
        <p
          className={
            compact
              ? 'text-[10px] font-semibold uppercase tracking-wide text-gray-500'
              : 'text-xs font-semibold uppercase tracking-wide text-gray-500'
          }
        >
          What we found
        </p>
        <p className={`mt-1 ${body}`}>
          Overlap with <strong>{conflictZoneName ?? 'a protected nature area'}</strong>
          {layerLabels ? ` (${layerLabels})` : ''}
          {overlapPercent != null ? ` · about ${overlapPercent}% of the area` : ''}
          {decision === 'JAH' ? ' · Board currently said yes' : ''}
          {decision && decision !== 'JAH' ? ` · Board decision: ${decision}` : ''}
        </p>
      </div>

      <div>
        <p
          className={
            compact
              ? 'text-[10px] font-semibold uppercase tracking-wide text-gray-500'
              : 'text-xs font-semibold uppercase tracking-wide text-gray-500'
          }
        >
          Why it matters
        </p>
        <p className={`mt-1 ${body}`}>{brief.citizenExplanation}</p>
      </div>

      {brief.confidence !== 'blocked' && (
        <div>
          <p
            className={
              compact
                ? 'text-[10px] font-semibold uppercase tracking-wide text-gray-500'
                : 'text-xs font-semibold uppercase tracking-wide text-gray-500'
            }
          >
            What you can do
          </p>
          <ul className={`mt-1 list-disc space-y-0.5 pl-4 ${body}`}>
            <li>Open the map (yellow outline) and save a screenshot</li>
            <li>Ask the Board to pause cutting until nature checks are clear</li>
            <li>Use “Write a letter” — edit it before sending; this is not legal advice</li>
          </ul>
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="text-[11px] font-semibold text-brand-700 hover:underline"
        >
          {showDetails ? 'Hide detail' : 'More detail (Board text & law)'}
        </button>
        {showDetails && (
          <div className={`mt-2 space-y-2 ${compact ? 'text-[10px]' : 'text-xs'} text-gray-600`}>
            <div className="rounded-md border border-gray-100 bg-gray-50 p-2">
              <p className="font-semibold text-gray-500">Board’s written reason</p>
              {reason?.trim() ? (
                <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap">{reason}</p>
              ) : (
                <p className="mt-1 text-gray-400">Not loaded yet.</p>
              )}
            </div>
            <div className="rounded-md border border-gray-100 bg-gray-50 p-2">
              <p className="font-semibold text-gray-500">Laws we matched</p>
              {brief.citations.length === 0 ? (
                <p className="mt-1 text-gray-400">None safe to show for this alert.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {brief.citations.slice(0, 4).map((c) => (
                    <li key={c.id}>
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-brand-800 hover:underline"
                      >
                        {formatCitation(c)}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
