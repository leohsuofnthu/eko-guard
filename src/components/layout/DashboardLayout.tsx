import type { ReactNode } from 'react';

import { Sidebar, type SidebarProps } from './Sidebar';

/** Left sidebar plus the main area (map and right-hand panel). */
export function DashboardLayout({ children, ...sidebar }: SidebarProps & { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fog-50 font-sans text-fog-800 lg:flex-row">
      <Sidebar {...sidebar} />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
