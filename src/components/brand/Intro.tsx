import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { CumulusMark } from './CumulusMark';
import { NordicForest } from './NordicForest';

const STORAGE_KEY = 'cumulus-intro-seen';

/** The intro shows once per browser session; the map is what people come back for. */
export function introAlreadySeen(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const POINTS = ['Nearby cutting', 'Mining and peat', 'Protected species', 'Nesting birds and green networks'];

/**
 * Full-screen welcome: slow clouds drifting over a spruce sky, the wordmark, one line of purpose and one button.
 * The motion is CSS only and switches off for visitors who prefer reduced motion.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  const enter = () => {
    if (leaving) return;
    setLeaving(true);
    try {
      sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* the intro may show again on reload, nothing else is lost */
    }
    window.setTimeout(onDone, 750);
  };

  useEffect(() => {
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') enter();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Cumulus"
      className={`fixed inset-0 z-[3000] flex items-center justify-center overflow-hidden text-white transition-all duration-[750ms] ease-[cubic-bezier(0.65,0,0.35,1)] ${
        leaving ? 'pointer-events-none -translate-y-6 opacity-0' : 'opacity-100'
      }`}
      style={{ background: 'linear-gradient(160deg, #062219 0%, #0a3329 48%, #175f4d 100%)' }}
    >
      {/* drifting clouds */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div
          className="cloud-a absolute -left-[12%] top-[8%] h-[62vh] w-[62vw] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(closest-side, rgb(255 255 255 / 0.2), transparent)' }}
        />
        <div
          className="cloud-b absolute -right-[10%] top-[34%] h-[70vh] w-[58vw] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(closest-side, rgb(191 223 208 / 0.22), transparent)' }}
        />
        <div
          className="cloud-a absolute bottom-[-18%] left-[22%] h-[58vh] w-[52vw] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(closest-side, rgb(94 170 141 / 0.28), transparent)' }}
        />
        <NordicForest tone="dark" className="absolute inset-x-0 bottom-0 h-[46%] w-full" />
        {/* a grid of small squares, fading out from the centre */}
        <div
          className="absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'linear-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.06) 1px, transparent 1px)',
            backgroundSize: '34px 34px',
            maskImage: 'radial-gradient(ellipse at center, black 5%, transparent 68%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 5%, transparent 68%)',
          }}
        />
      </div>

      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 text-center">
        <div className="rise" style={{ '--i': 0 } as React.CSSProperties}>
          <CumulusMark size={64} className="drop-shadow-[0_12px_28px_rgb(0_0_0/0.35)]" />
        </div>
        <h1 className="rise mt-6 font-display text-6xl font-medium tracking-tight sm:text-7xl" style={{ '--i': 1 } as React.CSSProperties}>
          Cumulus
        </h1>
        <p className="rise mt-5 max-w-lg text-heading leading-relaxed text-brand-100" style={{ '--i': 2 } as React.CSSProperties}>
          What gathers around every forest felling permit in Estonia, seen together instead of one notice at a time.
        </p>
        <ul className="rise mt-7 flex flex-wrap justify-center gap-2" style={{ '--i': 3 } as React.CSSProperties}>
          {POINTS.map((p) => (
            <li key={p} className="rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-small font-medium text-brand-100 backdrop-blur-sm">
              {p}
            </li>
          ))}
        </ul>
        <button
          ref={button}
          type="button"
          onClick={enter}
          className="rise group mt-10 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-body font-semibold text-brand-900 shadow-[0_14px_40px_-12px_rgb(0_0_0/0.5)] transition duration-300 hover:-translate-y-0.5 hover:bg-brand-50 hover:shadow-[0_18px_44px_-12px_rgb(0_0_0/0.55)]"
          style={{ '--i': 4 } as React.CSSProperties}
        >
          Open the map
          <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
        </button>
        <p className="rise mt-8 text-caption text-brand-300/80" style={{ '--i': 5 } as React.CSSProperties}>
          A screening aid, not a legal finding. Built on open data from the Estonian Environment Agency and the Land Board.
        </p>
      </div>
    </div>
  );
}
