import { AlertCircle, CheckCircle2, CircleHelp, Loader2, Search } from 'lucide-react';
import { useState } from 'react';

import type { ApiSourceStates, ApiSourceStatus } from '../../types';
import { CumulusMark } from '../brand/CumulusMark';

function StatusIcon({ status }: { status: ApiSourceStatus }) {
  if (status === 'idle') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-fog-400" />;
  }
  if (status === 'loading') {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-fog-500" />;
  }
  if (status === 'live') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-500" />;
  }
  if (status === 'fallback') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-sun" />;
  }
  return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-ember" />;
}

function statusLabel(status: ApiSourceStatus): string {
  switch (status) {
    case 'idle':
      return 'Click Load';
    case 'loading':
      return 'Connecting…';
    case 'live':
      return 'Live data';
    case 'fallback':
      return 'Demo data';
    case 'error':
      return 'Unavailable';
  }
}

export interface TopBarProps {
  sources: ApiSourceStates;
  /** Search: a notice number opens that permit; a place name opens the best-ranked notice there. */
  onSearch?: (query: string) => string | null;
}

/** One box for a notice number or a place. Returns a short message when nothing matched. */
function SearchBox({ onSearch }: { onSearch: (q: string) => string | null }) {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      role="search"
      data-tour="search"
      onSubmit={(e) => {
        e.preventDefault();
        const query = q.trim();
        if (!query) return;
        const m = onSearch(query);
        setMsg(m);
        if (!m) setQ('');
      }}
      // A row of its own on a phone (it would shrink to an icon there); inline on wider screens.
      className="relative order-last basis-full sm:order-none sm:basis-auto sm:min-w-0 sm:flex-1 sm:max-w-56"
    >
      <Search aria-hidden className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fog-400" />
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setMsg(null);
        }}
        placeholder="Notice number or place"
        aria-label="Search for a notice number or a place"
        className="w-full rounded-lg border border-fog-300 bg-white py-1.5 pl-7 pr-2 text-small text-fog-900 placeholder:text-fog-400 focus:border-brand-500 focus:outline-none"
      />
      {msg ? (
        <p role="status" className="absolute left-0 top-full mt-1 w-64 rounded-md border border-fog-200 bg-white px-2 py-1 text-caption text-fog-700 shadow-card">
          {msg}
        </p>
      ) : null}
    </form>
  );
}

/**
 * The bar across the top: logo, search and help. Nothing else: the area is found by searching, the time window sits on
 * the map where it has an effect, and the data status shows only when something is wrong.
 */
export function TopBar({ sources, onSearch }: TopBarProps) {
  const states = [sources.metsaregister, sources.eelis];
  const problem: ApiSourceStatus | null = states.includes('error') ? 'error' : states.includes('fallback') ? 'fallback' : null;

  return (
    <header className="relative z-[1000] flex shrink-0 flex-wrap items-center gap-2 border-b border-fog-200 bg-white/90 px-3 py-2 backdrop-blur-md">
      <CumulusMark size={28} className="shrink-0" />
      <h1 className="mr-1 font-display text-heading font-medium text-brand-900">Cumulus</h1>
      {onSearch ? <SearchBox onSearch={onSearch} /> : null}
      <div className="ml-auto flex items-center gap-1 text-fog-500">
        {problem ? (
          <span className="mr-1 inline-flex items-center gap-1 text-caption" title={statusLabel(problem)}>
            <StatusIcon status={problem} />
            <span className="hidden sm:inline">{statusLabel(problem)}</span>
          </span>
        ) : null}
        <a href="/help/" title="How it works" className="rounded-md p-1.5 text-brand-700 hover:bg-brand-50">
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">How it works</span>
        </a>
      </div>
    </header>
  );
}
