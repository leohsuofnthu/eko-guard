import { Check, Layers } from 'lucide-react';
import { useState } from 'react';

import { BASEMAPS, OVERLAYS, type BasemapId, type OverlayKey, type OverlayToggles } from '../../config/basemaps';

interface Props {
  basemap: BasemapId;
  onBasemapChange: (id: BasemapId) => void;
  /** Only shown while a permit is selected. */
  overlays: OverlayToggles | null;
  onOverlayChange: (key: OverlayKey, on: boolean) => void;
  /** The satellite check has been run for the selected permit. */
  satelliteReady: boolean;
}

/** Imagery choice and checkable layers, one frosted card in the bottom-right corner of the map. */
export function LayerControl({ basemap, onBasemapChange, overlays, onOverlayChange, satelliteReady }: Props) {
  // Open on wide screens; folded on narrow ones, where the map is small and the box would cover it.
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);

  return (
    <div className="absolute bottom-8 right-3 z-[450] w-[216px] overflow-hidden rounded-xl border border-white/60 bg-white/90 text-[11px] shadow-float backdrop-blur-md">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 px-3 py-2 font-semibold text-fog-800 transition-colors hover:bg-white/60"
      >
        <Layers className="h-3.5 w-3.5 text-brand-600" />
        Layers
        <span className="ml-auto text-[10px] font-medium text-fog-500">{open ? 'hide' : 'show'}</span>
      </button>

      {open ? (
        <div className="space-y-2.5 border-t border-fog-200/80 px-3 py-2.5">
          <div role="radiogroup" aria-label="Map imagery" className="flex rounded-lg bg-fog-100 p-0.5 font-semibold">
            {BASEMAPS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={basemap === b.id}
                title={b.hint}
                onClick={() => onBasemapChange(b.id)}
                className={`flex-1 rounded-md px-1.5 py-1 transition-all duration-200 ${
                  basemap === b.id ? 'bg-white text-brand-800 shadow-sm' : 'text-fog-600 hover:text-fog-800'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {overlays ? (
            <ul className="space-y-0.5">
              {OVERLAYS.map((o) => {
                const disabled = o.needsSatellite && !satelliteReady;
                const on = overlays[o.key] && !disabled;
                return (
                  <li key={o.key} title={o.hint}>
                    <label
                      className={`flex items-center gap-2 rounded-md px-1 py-1 transition-colors ${
                        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:bg-fog-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={disabled}
                        onChange={(e) => onOverlayChange(o.key, e.target.checked)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className="grid h-4 w-4 shrink-0 place-items-center rounded border-2 transition-all duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400"
                        style={{ borderColor: o.color, background: on ? o.color : 'transparent' }}
                      >
                        {on ? <Check className="h-2.5 w-2.5 text-black/70" strokeWidth={3.5} /> : null}
                      </span>
                      <span className="leading-tight text-fog-700">{o.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[10px] leading-snug text-fog-500">Select a permit to see its layers.</p>
          )}
          {overlays && !satelliteReady ? (
            <p className="rounded-md bg-brand-50 px-2 py-1.5 text-[10px] leading-snug text-brand-800">
              Run “Analyze tree cover” in the panel to switch on the satellite layers.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
