import { Layers } from 'lucide-react';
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

/** Imagery choice and checkable layers, one box in the corner of the map. */
export function LayerControl({ basemap, onBasemapChange, overlays, onOverlayChange, satelliteReady }: Props) {
  const [open, setOpen] = useState(true);

  return (
    <div className="absolute right-2 top-2 z-[450] w-[210px] rounded-md border border-gray-200 bg-white/95 text-[11px] shadow-sm backdrop-blur-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 px-2.5 py-1.5 font-bold text-gray-800"
      >
        <Layers className="h-3.5 w-3.5 text-brand-600" />
        Layers
        <span className="ml-auto text-[10px] font-medium text-gray-400">{open ? 'hide' : 'show'}</span>
      </button>

      {open ? (
        <div className="space-y-2 border-t border-gray-100 px-2.5 py-2">
          <div role="radiogroup" aria-label="Map imagery" className="flex overflow-hidden rounded border border-gray-200 font-semibold">
            {BASEMAPS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={basemap === b.id}
                title={b.hint}
                onClick={() => onBasemapChange(b.id)}
                className={`flex-1 px-1.5 py-1 ${basemap === b.id ? 'bg-brand-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {overlays ? (
            <ul className="space-y-1">
              {OVERLAYS.map((o) => {
                const disabled = o.needsSatellite && !satelliteReady;
                return (
                  <li key={o.key} title={o.hint}>
                    <label className={`flex items-center gap-1.5 ${disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}>
                      <input
                        type="checkbox"
                        checked={overlays[o.key] && !disabled}
                        disabled={disabled}
                        onChange={(e) => onOverlayChange(o.key, e.target.checked)}
                        className="accent-brand-600"
                      />
                      <i className="h-3 w-3 shrink-0 rounded-sm border border-black/20" style={{ background: o.color }} />
                      <span className="leading-tight text-gray-700">{o.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[10px] leading-snug text-gray-400">Select a permit to see its layers.</p>
          )}
          {overlays && !satelliteReady ? (
            <p className="text-[10px] leading-snug text-gray-400">Run “Analyze tree cover” in the panel to enable the satellite layers.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
