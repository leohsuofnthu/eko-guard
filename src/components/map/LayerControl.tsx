import { Check, Layers } from 'lucide-react';
import { useState } from 'react';

import {
  BASEMAPS,
  OVERLAYS,
  OVERLAY_GROUPS,
  type BasemapId,
  type OverlayKey,
  type OverlayToggles,
} from '../../config/basemaps';

interface Props {
  basemap: BasemapId;
  onBasemapChange: (id: BasemapId) => void;
  /** Only shown while a permit is selected. */
  overlays: OverlayToggles | null;
  onOverlayChange: (key: OverlayKey, on: boolean) => void;
  /** The satellite check has been run for the selected permit. */
  satelliteReady: boolean;
}

/** Imagery choice and checkable layers: a small "Layers" pill in the top-right corner that drops a frosted card down. */
export function LayerControl({ basemap, onBasemapChange, overlays, onOverlayChange, satelliteReady }: Props) {
  // Folded by default on every screen so the map stays clear; one tap opens it.
  const [open, setOpen] = useState(false);
  const activeCount = overlays
    ? OVERLAYS.filter((o) => overlays[o.key] && !(o.needsSatellite && !satelliteReady)).length
    : 0;

  return (
    <div className="absolute right-2 top-2 z-[450] flex flex-col items-end gap-1.5 text-[11px]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-md border border-fog-200 bg-white/95 px-2 py-1 font-semibold text-fog-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
      >
        <Layers className="h-3 w-3 text-brand-600" />
        Layers
        {overlays ? (
          <span className="ml-0.5 rounded-full bg-fog-100 px-1.5 text-[10px] font-medium tabular-nums text-fog-600">
            {activeCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="max-h-[min(70vh,480px)] w-[256px] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-white/60 bg-white/90 shadow-float backdrop-blur-md">
          <div className="px-3 py-2.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-fog-500">Imagery</p>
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
          </div>

          {overlays ? (
            OVERLAY_GROUPS.map((group) => {
              const items = OVERLAYS.filter((o) => o.group === group.id);
              return (
                <div key={group.id} className="border-t border-fog-200/80 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-fog-500">{group.label}</p>
                  {group.hint ? <p className="mb-1 text-[10px] leading-snug text-fog-400">{group.hint}</p> : null}
                  <ul className="mt-1 space-y-0.5">
                    {items.map((o) => {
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
                          {o.desc || o.legend ? (
                            <div className={`mb-1 ml-7 mr-1 space-y-0.5 text-[10px] leading-snug text-fog-500 ${disabled ? 'opacity-40' : ''}`}>
                              {o.desc ? <p>{o.desc}</p> : null}
                              {o.legend?.map((l) => (
                                <p key={l.color} className="flex gap-1.5">
                                  <span aria-hidden className="mt-[3px] h-2 w-2 shrink-0 rounded-sm" style={{ background: l.color }} />
                                  <span>{l.text}</span>
                                </p>
                              ))}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {group.id === 'satellite' && !satelliteReady ? (
                    <p className="mt-1.5 rounded-md bg-brand-50 px-2 py-1.5 text-[10px] leading-snug text-brand-800">
                      Run “Analyze tree cover” in the panel to switch these on.
                    </p>
                  ) : null}
                </div>
              );
            })
          ) : (
            <p className="border-t border-fog-200/80 px-3 py-2.5 text-[10px] leading-snug text-fog-500">
              Select a permit to see its layers.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
