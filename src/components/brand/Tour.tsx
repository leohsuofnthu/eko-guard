import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';

/** One step: the element it points at (a `data-tour` name; none = a centred card), a title and one or two sentences. */
export interface TourStep {
  target?: string;
  title: string;
  text: string;
}

/** First visit: what the screen is and how to start. */
export const MAIN_TOUR: TourStep[] = [
  {
    title: 'Welcome to Cumulus',
    text: 'It ranks felling notices that can still be challenged, so you know which to check first. A quick look around:',
  },
  {
    target: 'list',
    title: 'What to check',
    text: 'The ranked list. The ones at the top are worth a look first.',
  },
  {
    target: 'first-card',
    title: 'Tap one',
    text: 'The map flies to it and the panel says what surrounds it.',
  },
  {
    target: 'search',
    title: 'Looking for something?',
    text: 'Type a notice number, a village or a protected area such as Haanja.',
  },
  {
    target: 'map-tabs',
    title: 'Three maps',
    text: 'Look first shows the places to check, Pressure the most-cut protected areas, Protected areas their outlines.',
  },
];

/** The first time a permit opens: the parts of the permit view worth knowing. */
export const PERMIT_TOUR: TourStep[] = [
  {
    target: 'protected-answer',
    title: 'The answer first',
    text: 'Whether this permit lies in a protected area, and which one.',
  },
  {
    target: 'around',
    title: 'Around this permit',
    text: 'What is nearby, in the same colours as the map. Tap a line to see only that on the map.',
  },
  {
    target: 'map-layers',
    title: 'More on the map',
    text: 'Map layers switches on more: trails, water, the green network and others.',
  },
];

const done = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return true; // storage blocked: do not nag on every visit
  }
};

/** Show a tour once per browser (or always with /?tour=1, for testing and workshops). */
export function shouldShowTour(key: string): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('tour') === '1') return true;
  } catch {
    /* no URL access */
  }
  return !done(key);
}

const visibleRect = (name: string): DOMRect | null => {
  const el = document.querySelector(`[data-tour="${name}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
};

/**
 * A pointing tour: each step highlights the real element (the rest of the screen dims a little) and puts the explanation
 * right next to it. A step whose element is not on screen (the map on a phone, say) is skipped.
 */
export function Tour({ steps, storageKey, onDone }: { steps: TourStep[]; storageKey: string; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [, setTick] = useState(0);

  const finish = () => {
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      /* storage blocked */
    }
    onDone();
  };

  // Find the element; wait a little for it (lists and panels load), and skip the step if it never appears.
  useEffect(() => {
    if (step >= steps.length) {
      finish();
      return;
    }
    setRect(null); // nothing shows while the next element is being found, so a skipped step never flashes
    const target = steps[step].target;
    if (!target) return; // a centred step needs nothing found
    let tries = 0;
    const find = () => {
      const r = visibleRect(target);
      if (r) {
        document.querySelector(`[data-tour="${target}"]`)?.scrollIntoView({ block: 'nearest' });
        setRect(visibleRect(target));
        return;
      }
      if (++tries > 10) setStep((s) => s + 1);
      else timer = window.setTimeout(find, 200);
    };
    let timer = window.setTimeout(find, 50);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Follow the element when the window resizes or the page scrolls.
  useLayoutEffect(() => {
    const update = () => {
      const t = step < steps.length ? steps[step].target : undefined;
      setRect(t ? visibleRect(t) : null);
      setTick((t) => t + 1);
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step, steps]);

  if (step >= steps.length) return null;
  const s = steps[step];
  const centred = !s.target;
  if (!centred && !rect) return null;
  const last = step === steps.length - 1;
  const pad = 6;
  const cardW = Math.min(300, window.innerWidth - 24);
  // Below the element when there is room, otherwise above it; kept inside the screen.
  const below = rect ? rect.bottom + 180 < window.innerHeight : false;
  const top = !rect ? Math.max(12, window.innerHeight / 2 - 110) : below ? rect.bottom + pad + 8 : Math.max(8, rect.top - pad - 8 - 170);
  const left = !rect
    ? (window.innerWidth - cardW) / 2
    : Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), window.innerWidth - cardW - 12);

  return (
    <div className="fixed inset-0 z-[1300]" role="dialog" aria-label="Quick tour">
      {/* The highlight: a ring around the element, the rest dimmed by one big shadow. Clicks pass to nothing. */}
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-xl ring-2 ring-sun transition-all duration-300"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgb(10 51 41 / 0.35)',
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none fixed inset-0" style={{ background: 'rgb(10 51 41 / 0.35)' }} />
      )}
      <div className="fixed rounded-xl border border-fog-200 bg-white p-4 shadow-float transition-all duration-300" style={{ top, left, width: cardW }}>
        <div className="flex items-start justify-between gap-3">
          <p className="eyebrow text-brand-700">
            {step + 1} of {steps.length}
          </p>
          <button type="button" onClick={finish} aria-label="Skip the tour" className="-m-1 rounded p-1 text-fog-400 hover:text-fog-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 className="mt-1 font-display text-title font-medium text-fog-900">{s.title}</h2>
        <p className="mt-1 text-body text-fog-700">{s.text}</p>
        <div className="mt-3 flex items-center justify-end gap-2">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="rounded-lg px-3 py-1.5 text-small font-semibold text-fog-600 hover:bg-fog-100">
              Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (last ? finish() : setStep(step + 1))}
            className="rounded-lg bg-brand-700 px-3 py-1.5 text-small font-semibold text-white hover:bg-brand-600"
          >
            {last ? 'Got it' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
