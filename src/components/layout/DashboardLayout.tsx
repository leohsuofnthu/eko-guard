import type { ReactNode } from 'react';

import { TopBar, type TopBarProps } from './TopBar';

/** The top bar, then the main area (map and the list or permit panel). */
export function DashboardLayout({ children, ...bar }: TopBarProps & { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fog-50 font-sans text-fog-800">
      <TopBar {...bar} />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
