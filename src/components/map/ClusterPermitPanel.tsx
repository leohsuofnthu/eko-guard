import { X } from 'lucide-react';

import type { HeatCluster } from '../../services/heatClusters';
import type { PermitFeature } from '../../types';

interface ClusterPermitPanelProps {
  cluster: HeatCluster;
  permits: PermitFeature[];
  riskById: Map<string, { score: number; level: string }>;
  onClose: () => void;
  onSelectPermit: (permitId: string) => void;
}

export function ClusterPermitPanel({
  cluster,
  permits,
  riskById,
  onClose,
  onSelectPermit,
}: ClusterPermitPanelProps) {
  const sorted = [...permits].sort((a, b) => {
    const sa = riskById.get(a.properties.id)?.score ?? 0;
    const sb = riskById.get(b.properties.id)?.score ?? 0;
    return sb - sa;
  });

  return (
    <div className="absolute right-3 top-10 z-[500] flex max-h-[min(60vh,420px)] w-[min(100%-1.5rem,280px)] flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
      <div className="flex items-start justify-between gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            Pressure zone
          </p>
          <p className="text-xs font-bold text-gray-900">
            {cluster.count} permit{cluster.count === 1 ? '' : 's'}
          </p>
          <p className="text-[11px] text-gray-600">
            Avg {cluster.avgHarm} · max {cluster.maxHarm}
            {cluster.conflictCount > 0
              ? ` · ${cluster.conflictCount} conflict`
              : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
          aria-label="Close list"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <ul className="custom-scrollbar flex-1 overflow-y-auto p-1.5">
        {sorted.map((f) => {
          const p = f.properties;
          const risk = riskById.get(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelectPermit(p.id)}
                className="mb-1 w-full rounded-md border border-gray-100 px-2.5 py-2 text-left transition-colors hover:border-brand-300 hover:bg-brand-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-900">{p.id}</span>
                  {risk && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        risk.score >= 70
                          ? 'bg-red-100 text-red-800'
                          : risk.score >= 45
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {risk.score}/100
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-gray-600">
                  {p.type}
                  {p.area ? ` · ${p.area}` : ''}
                  {p.status === 'conflict' ? ' · conflict' : ''}
                </p>
                <p className="mt-1 text-[10px] font-semibold text-brand-700">
                  Open detail map →
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
