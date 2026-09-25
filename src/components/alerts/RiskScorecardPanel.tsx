import { Clock3, Layers, Droplets, Building2, MapPin } from 'lucide-react';

import type { HarmScorecard } from '../../services/riskScorecard';
import { ownershipLabel } from '../../services/riskScorecard';

interface RiskScorecardPanelProps {
  card: HarmScorecard;
  compact?: boolean;
}

function levelStyles(level: HarmScorecard['level']): string {
  switch (level) {
    case 'critical':
      return 'bg-red-100 text-red-900 border-red-300';
    case 'high':
      return 'bg-orange-100 text-orange-900 border-orange-300';
    case 'medium':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    default:
      return 'bg-emerald-100 text-emerald-900 border-emerald-300';
  }
}

export function RiskScorecardPanel({
  card,
  compact = false,
}: RiskScorecardPanelProps) {
  return (
    <div
      className={`rounded-xl border p-4 ${levelStyles(card.level)} ${
        compact ? 'text-xs' : 'text-sm'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wide">
          Rule harm score
        </span>
        <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold">
          {card.score}/100 · {card.level}
        </span>
      </div>
      <p className={compact ? 'leading-snug' : 'leading-relaxed'}>
        {card.summary}
      </p>

      <div
        className={`mt-3 rounded-lg border border-white/80 bg-white/45 p-3 ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 opacity-80" />
          <span className="text-[10px] font-bold uppercase tracking-wide">
            Area pattern pressure
          </span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 font-bold">
            {card.patternScore}/100 · {card.patternLevel}
          </span>
        </div>
        <p className="leading-snug opacity-95">{card.patternSummary}</p>
        {!compact && (
          <p className="mt-2 text-[10px] opacity-70">
            {card.patternHeuristicNote}
          </p>
        )}
      </div>

      <div
        className={`mt-3 grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}
      >
        <div className="flex items-start gap-1.5 rounded-lg bg-white/60 p-2">
          <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p className="text-[10px] font-semibold uppercase opacity-70">
              Dispute
            </p>
            <p className="font-semibold">
              {card.timeline.daysLeftToDispute == null
                ? 'n/a'
                : card.timeline.daysLeftToDispute > 0
                  ? `${card.timeline.daysLeftToDispute}d left`
                  : 'closed'}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-1.5 rounded-lg bg-white/60 p-2">
          <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p className="text-[10px] font-semibold uppercase opacity-70">
              Nearby
            </p>
            <p className="font-semibold">
              {card.cumulative.nearbyCount} / {card.cumulative.radiusKm}km
            </p>
          </div>
        </div>
        <div className="flex items-start gap-1.5 rounded-lg bg-white/60 p-2">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p className="text-[10px] font-semibold uppercase opacity-70">
              Owner
            </p>
            <p className="font-semibold">{ownershipLabel(card.ownership)}</p>
          </div>
        </div>
        <div className="flex items-start gap-1.5 rounded-lg bg-white/60 p-2">
          <Droplets className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p className="text-[10px] font-semibold uppercase opacity-70">
              Drainage
            </p>
            <p className="font-semibold">
              {card.drainageRisk ? 'Flagged' : 'No signal'}
            </p>
          </div>
        </div>
      </div>

      {!compact && (
        <>
          <ul className="mt-3 space-y-1.5">
            {card.factors.map((f) => (
              <li
                key={f.id}
                className="rounded-lg bg-white/55 px-2.5 py-1.5 text-xs"
              >
                <span className="font-semibold">
                  +{f.points} {f.label}
                </span>
                <span className="opacity-80"> — {f.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[10px] opacity-70">{card.plannedOnlyNote}</p>
          {card.timeline.daysUntilExpiry != null && (
            <p className="mt-1 text-[10px] opacity-70">
              Permit validity (~2y):{' '}
              {card.timeline.expired
                ? 'expired'
                : `${card.timeline.daysUntilExpiry}d remaining`}
              {card.timeline.inActionWindow
                ? ' · inside ~10d post-approval window'
                : ''}
            </p>
          )}
        </>
      )}
    </div>
  );
}
