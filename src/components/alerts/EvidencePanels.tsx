import { HABITAT_LAYER_BY_ID } from '../../config/habitatLayers';
import type { LegalRiskBrief } from '../../services/legalAgent';
import { formatCitation } from '../../services/legalAgent';
import type { HabitatLayerId } from '../../types';

interface EvidencePanelsProps {
  brief: LegalRiskBrief;
  conflictLayers?: HabitatLayerId[];
  conflictZoneName?: string;
  overlapPercent?: number;
  reason?: string;
  decision?: string;
  compact?: boolean;
}

/**
 * Three evidence streams: map conflict | official reason | our citations.
 * Explainers are shown as citizen text, never mixed into Legal citations.
 */
export function EvidencePanels({
  brief,
  conflictLayers = [],
  conflictZoneName,
  overlapPercent,
  reason,
  decision,
  compact = false,
}: EvidencePanelsProps) {
  const layerLabels = conflictLayers
    .map((id) => HABITAT_LAYER_BY_ID[id]?.label ?? id)
    .join(', ');

  const confStyle =
    brief.confidence === 'high'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : brief.confidence === 'medium'
        ? 'bg-amber-50 text-amber-900 border-amber-200'
        : 'bg-red-50 text-red-800 border-red-200';

  const box = compact
    ? 'rounded border border-gray-100 bg-white/90 p-2'
    : 'rounded-lg border border-gray-200 bg-gray-50/80 p-3';
  const title = compact
    ? 'text-[10px] font-bold uppercase tracking-wide text-gray-500'
    : 'text-xs font-bold uppercase tracking-wide text-gray-500';
  const body = compact
    ? 'mt-1 text-[10px] leading-relaxed text-gray-700'
    : 'mt-1.5 text-xs leading-relaxed text-gray-700';

  return (
    <div className={compact ? 'mt-2 space-y-2' : 'space-y-3'}>
      <div className={`rounded border px-2 py-1 text-[10px] font-semibold ${confStyle}`}>
        Retrieval: {brief.confidence}
        {brief.confidence === 'blocked'
          ? ' — citations withheld'
          : brief.confidence === 'medium'
            ? ' — verify; reason missing'
            : ' — tag match + reason'}
      </div>

      <div className={box}>
        <p className={title}>1 · Map conflict</p>
        <p className={body}>
          {conflictZoneName ?? 'Protected habitat'}
          {layerLabels ? ` · ${layerLabels}` : ''}
          {overlapPercent != null ? ` · ~${overlapPercent}% overlap` : ''}
          {decision ? ` · decision ${decision}` : ''}
        </p>
      </div>

      <div className={box}>
        <p className={title}>2 · Official reason (Board)</p>
        {reason?.trim() ? (
          <p className={`${body} max-h-28 overflow-y-auto whitespace-pre-wrap`}>
            {reason}
          </p>
        ) : (
          <p className={`${body} text-gray-400`}>
            No otsuse põhjendus loaded — Board voice missing for comparison.
          </p>
        )}
      </div>

      <div className={box}>
        <p className={title}>3 · Our legal references</p>
        {brief.citations.length === 0 ? (
          <p className={`${body} text-gray-400`}>
            No safe citations for this conflict type.
          </p>
        ) : (
          <ul className={`mt-1 space-y-1.5 ${compact ? 'text-[10px]' : 'text-xs'}`}>
            {brief.citations.slice(0, compact ? 3 : 6).map((c) => (
              <li key={c.id} className="text-gray-800">
                <span className="font-semibold">{formatCitation(c)}</span>
                {!compact && (
                  <span className="mt-0.5 block text-gray-600">
                    {c.text.slice(0, 160)}
                    {c.text.length > 160 ? '…' : ''}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={box}>
        <p className={title}>Why this matters (citizen)</p>
        <p className={`${body} whitespace-pre-wrap`}>{brief.citizenExplanation}</p>
      </div>
    </div>
  );
}
