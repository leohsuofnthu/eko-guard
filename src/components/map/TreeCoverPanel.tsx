import { Loader2, Trees } from 'lucide-react';

import type { TreeCoverState } from '../../services/treeCover';

interface Props {
  state: TreeCoverState;
  onAnalyze: () => void;
  radiusKm: number;
  show: boolean;
  onShowChange: (show: boolean) => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** "Analyze tree cover" button, progress bar while the job runs, and the result at the chosen radius. */
export function TreeCoverPanel({ state, onAnalyze, radiusKm, show, onShowChange }: Props) {
  if (state.status === 'unavailable') return null;

  return (
    <div className="rounded-md border border-gray-200 px-2 py-1.5">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
        <Trees className="h-3 w-3" /> Tree cover from satellite
      </p>

      {state.status === 'checking' ? <p className="mt-1 text-[11px] text-gray-400">Checking…</p> : null}

      {state.status === 'missing' || state.status === 'error' ? (
        <div className="mt-1 space-y-1">
          {state.status === 'error' ? <p className="text-[11px] text-red-600">{state.message}</p> : null}
          <button
            type="button"
            onClick={onAnalyze}
            className="w-full rounded-md bg-brand-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            {state.status === 'error' ? 'Try again' : 'Analyze tree cover'}
          </button>
          {state.status === 'missing' ? (
            <p className="text-[10px] leading-snug text-gray-400">Reads the latest clear summer image. Takes 1–3 minutes.</p>
          ) : null}
        </div>
      ) : null}

      {state.status === 'running' ? (
        <div className="mt-1" role="status" aria-live="polite">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
            Analyzing… {state.percent}%
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${Math.max(state.percent, 4)}%` }} />
          </div>
          <p className="mt-1 truncate text-[10px] text-gray-500">{state.label}</p>
        </div>
      ) : null}

      {state.status === 'ready' ? <Result state={state} radiusKm={radiusKm} show={show} onShowChange={onShowChange} /> : null}
    </div>
  );
}

function Result({ state, radiusKm, show, onShowChange }: { state: Extract<TreeCoverState, { status: 'ready' }>; radiusKm: number; show: boolean; onShowChange: (s: boolean) => void }) {
  const { meta } = state;
  const s = meta.sharesByRadiusKm[String(radiusKm)] ?? meta.sharesByRadiusKm['5'];
  const trees = s.young + s.mature;
  const platform = meta.scene.platform ? ` (Sentinel-${meta.scene.platform.replace(/^sentinel-/, '').toUpperCase()})` : '';
  return (
    <div className="mt-1 space-y-1">
      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-gray-700">
        <input type="checkbox" checked={show} onChange={(e) => onShowChange(e.target.checked)} className="accent-brand-600" />
        Show on map
      </label>
      <p className="text-[12px] font-semibold text-gray-800">
        {pct(s.open)} of the {Math.round(s.forestHa)} ha of forest within {radiusKm} km has no trees now
      </p>
      <div className="flex h-2.5 overflow-hidden rounded-full" title={`trees ${pct(trees)} · open ${pct(s.open)}`}>
        <div style={{ width: pct(trees), background: '#16803a' }} />
        <div style={{ width: pct(s.open), background: '#e53e2a' }} />
      </div>
      <p className="text-[10px] leading-snug text-gray-500">
        <span className="font-semibold text-[#16803a]">trees {pct(trees)}</span> ·{' '}
        <span className="font-semibold text-[#e53e2a]">open {pct(s.open)}</span> · image {meta.scene.date}
        {platform}
      </p>
      <p className="text-[10px] leading-snug text-gray-400">
        Screening estimate, about ±10 points. Open land can be a cut, a meadow or a bog edge. Fields and bogs are not counted. Not the state on the permit date.
      </p>
    </div>
  );
}
