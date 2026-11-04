import { Loader2, Satellite } from 'lucide-react';

import { OVERLAYS } from '../../config/basemaps';
import type { TreeCoverState } from '../../services/treeCover';
import { CountUp } from '../ui/CountUp';

interface Props {
  state: TreeCoverState;
  onAnalyze: () => void;
  radiusKm: number;
}

const TREES = OVERLAYS.find((o) => o.key === 'trees')!.color;
const OPEN = OVERLAYS.find((o) => o.key === 'open_free')!.color;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** "Analyze tree cover" button, progress bar while the job runs, and the result at the chosen radius. */
export function TreeCoverPanel({ state, onAnalyze, radiusKm }: Props) {
  if (state.status === 'unavailable') return null;

  return (
    <div className="overflow-hidden rounded-xl border border-fog-200 bg-white shadow-card">
      <p className="flex items-center gap-1.5 border-b border-fog-100 bg-fog-50 px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-fog-500">
        <Satellite className="h-3.5 w-3.5 text-brand-600" /> Tree cover from satellite
      </p>

      <div className="px-3 py-3">
        {state.status === 'checking' ? <p className="text-[11px] text-fog-400">Checking…</p> : null}

        {state.status === 'missing' || state.status === 'error' ? (
          <div className="space-y-2">
            {state.status === 'error' ? <p className="rounded-md bg-[#fdece8] px-2 py-1.5 text-[11px] text-[#9c2d17]">{state.message}</p> : null}
            <button
              type="button"
              onClick={onAnalyze}
              className="group relative w-full overflow-hidden rounded-lg bg-brand-700 px-3 py-2.5 text-[13px] font-semibold text-white shadow-sm transition duration-300 hover:-translate-y-px hover:bg-brand-600 hover:shadow-md active:translate-y-0"
            >
              {state.status === 'error' ? 'Try again' : 'Analyze tree cover'}
            </button>
            {state.status === 'missing' ? (
              <p className="text-[10.5px] leading-snug text-fog-500">Reads the latest clear summer image. Takes 1–3 minutes.</p>
            ) : null}
          </div>
        ) : null}

        {state.status === 'running' ? (
          <div role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-fog-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
              Analyzing <span className="tabular-nums text-fog-500">{state.percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-fog-100">
              <div className="shimmer-bar h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.max(state.percent, 4)}%` }} />
            </div>
            <p className="mt-2 truncate text-[10.5px] text-fog-500">{state.label}</p>
          </div>
        ) : null}

        {state.status === 'ready' ? <Result state={state} radiusKm={radiusKm} /> : null}
      </div>
    </div>
  );
}

function Result({ state, radiusKm }: { state: Extract<TreeCoverState, { status: 'ready' }>; radiusKm: number }) {
  const { meta } = state;
  const s = meta.sharesByRadiusKm[String(radiusKm)] ?? meta.sharesByRadiusKm['5'];
  const trees = s.young + s.mature;
  const platform = meta.scene.platform ? ` · Sentinel-${meta.scene.platform.replace(/^sentinel-/, '').toUpperCase()}` : '';
  return (
    <div className="space-y-2.5">
      <div className="flex items-end gap-2.5">
        <p className="font-display text-[44px] font-medium leading-none tracking-tight text-fog-900">
          <CountUp value={s.open * 100} />
          <span className="text-[26px] text-fog-400">%</span>
        </p>
        <p className="pb-1 text-[11.5px] leading-snug text-fog-600">
          of the {Math.round(s.forestHa)} ha of forest within {radiusKm} km has no trees now
        </p>
      </div>

      <div className="flex h-2.5 overflow-hidden rounded-full bg-fog-100" title={`trees ${pct(trees)} · open ${pct(s.open)}`}>
        <div className="transition-[width] duration-700 ease-out" style={{ width: pct(trees), background: TREES }} />
        <div className="transition-[width] duration-700 ease-out" style={{ width: pct(s.open), background: OPEN }} />
      </div>
      <p className="text-[10.5px] leading-snug text-fog-500">
        <span className="font-semibold text-brand-700">trees {pct(trees)}</span> · <span className="font-semibold text-ember">open {pct(s.open)}</span> · image{' '}
        {meta.scene.date}
        {platform}
      </p>
      <p className="text-[10.5px] leading-snug text-fog-400">
        Turn the colours on and off in the Layers box on the map. A screening estimate, about ±10 points, and it can run higher in some years when the
        satellite's processing changes: read it against the ranking above rather than as an exact share. Open land can be a cut, a meadow or a bog edge.
        Fields and bogs are not counted. This is the state on the image date, not on the permit date.
      </p>
    </div>
  );
}
