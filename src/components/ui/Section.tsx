import { ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

const KEY = 'cumulus.sections';

function loadOpen(id: string): boolean | undefined {
  try {
    const v = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>)[id];
    return typeof v === 'boolean' ? v : undefined;
  } catch {
    return undefined;
  }
}

function saveOpen(id: string, open: boolean): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>;
    localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: open }));
  } catch {
    // private window or storage blocked: the section still works, it just forgets
  }
}

interface SectionProps {
  /** Stable id; the open/closed choice is remembered per viewer under it. */
  id: string;
  title: string;
  /** One line shown under the title while the section is closed, so a closed section still says what is inside. */
  summary?: ReactNode;
  /** Small count or value at the right of the header. */
  badge?: ReactNode;
  defaultOpen?: boolean;
  /** Runs each time the section opens (for content loaded on demand). */
  onOpen?: () => void;
  children: ReactNode;
}

/**
 * A panel section that folds. The header is one button: label, optional summary while closed, badge, chevron.
 * Every section in the side panel uses this, so they all look and behave the same.
 */
export function Section({ id, title, summary, badge, defaultOpen = false, onOpen, children }: SectionProps) {
  const [open, setOpen] = useState(() => loadOpen(id) ?? defaultOpen);
  // A section remembered as open loads its content on mount, as if it had just been opened.
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const startedOpen = useRef(open);
  useEffect(() => {
    if (startedOpen.current) onOpenRef.current?.();
  }, []);
  const bodyId = useId();
  const toggle = () => {
    const next = !open;
    setOpen(next);
    saveOpen(id, next);
    if (next) onOpen?.();
  };
  return (
    <section className="border-t border-fog-200/70">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full items-start gap-2 px-4 py-3 text-left transition-colors hover:bg-fog-100/60"
      >
        <span className="min-w-0 flex-1">
          <span className="eyebrow block text-fog-500">{title}</span>
          {!open && summary ? <span className="mt-1 block text-small text-fog-700">{summary}</span> : null}
        </span>
        {badge != null ? <span className="shrink-0 text-caption font-semibold tabular-nums text-fog-500">{badge}</span> : null}
        <ChevronRight
          aria-hidden
          className={`h-3.5 w-3.5 shrink-0 text-fog-400 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {open ? (
        <div id={bodyId} className="px-4 pb-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}

/** Shows the first `limit` items and a "Show N more" button for the rest. */
export function SeeMore<T>({
  items,
  limit,
  render,
  className,
}: {
  items: T[];
  limit: number;
  render: (item: T, index: number) => ReactNode;
  className?: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  const hidden = items.length - limit;
  return (
    <>
      <ul className={className}>{shown.map(render)}</ul>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-2 rounded-md text-small font-semibold text-brand-700 transition-colors hover:text-brand-900"
        >
          {all ? 'Show less' : `Show ${hidden} more`}
        </button>
      ) : null}
    </>
  );
}

/** A quiet link-style line that opens a short explanation in place. */
export function InfoToggle({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="text-caption font-medium text-fog-500 underline decoration-fog-300 underline-offset-2 transition-colors hover:text-fog-700"
      >
        {label}
      </button>
      {open ? <p className="mt-1 text-caption text-fog-500">{children}</p> : null}
    </div>
  );
}

/** A small "?" that opens one plain sentence in place, with a link to the glossary. For the words testers mixed up. */
export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-label={`What is ${label}?`}
        className="ml-1 grid h-4 w-4 place-items-center rounded-full border border-fog-300 bg-white text-[10px] font-bold leading-none text-fog-500 hover:border-fog-400 hover:text-fog-800"
      >
        ?
      </button>
      {open ? (
        <span
          role="note"
          className="absolute left-0 top-5 z-30 block w-56 rounded-lg border border-fog-200 bg-white p-2.5 text-left text-small font-normal normal-case tracking-normal text-fog-700 shadow-float"
        >
          {children}{' '}
          <a href="/help/#glossary" className="font-semibold text-brand-700 hover:text-brand-900">
            Glossary
          </a>
        </span>
      ) : null}
    </span>
  );
}

/** Phone only: a grab bar at the top of a bottom panel. Tap to make the panel tall (map pushed aside) or half height. */
export function SheetHandle({ tall, onToggle }: { tall: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={tall ? 'Show more map' : 'Show more list'}
      aria-expanded={tall}
      className="flex w-full shrink-0 justify-center py-1.5 lg:hidden"
    >
      <span className="h-1 w-10 rounded-full bg-fog-300" />
    </button>
  );
}
