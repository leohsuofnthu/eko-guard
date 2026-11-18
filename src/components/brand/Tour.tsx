import { X } from 'lucide-react';
import { useState } from 'react';

const KEY = 'cumulus.tour.done';

const STEPS = [
  {
    title: 'What to check',
    text: 'The list on the right ranks felling notices that can still be challenged. The ones at the top are worth a look first.',
  },
  {
    title: 'Tap one',
    text: 'The map flies to it and rings it in yellow. The panel says first whether it is in a protected area.',
  },
  {
    title: 'Around this permit',
    text: 'Plain numbers for what is nearby, in the same colours as the map. Tap a line to see only that. Map layers adds more: trails, water, green network.',
  },
];

/** Shown once (or with /?tour=1): the workshop's most confusing moment was landing, so three short steps orient people. */
export function shouldShowTour(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('tour') === '1') return true;
    return localStorage.getItem(KEY) !== '1';
  } catch {
    return false;
  }
}

export function Tour({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const finish = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // storage blocked: the tour just shows again next time
    }
    onDone();
  };
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div
      role="dialog"
      aria-label="Quick tour"
      className="fixed left-1/2 top-16 z-[1200] w-[min(22rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-xl border border-fog-200 bg-white p-4 shadow-float"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow text-brand-700">
          Step {step + 1} of {STEPS.length}
        </p>
        <button type="button" onClick={finish} aria-label="Skip the tour" className="-m-1 rounded p-1 text-fog-400 hover:text-fog-700">
          <X className="h-4 w-4" />
        </button>
      </div>
      <h2 className="mt-1 font-display text-title font-medium text-fog-900">{s.title}</h2>
      <p className="mt-1 text-body text-fog-700">{s.text}</p>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === step ? 'bg-brand-700' : 'bg-fog-300'}`} />
          ))}
        </div>
        <div className="flex gap-2">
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
