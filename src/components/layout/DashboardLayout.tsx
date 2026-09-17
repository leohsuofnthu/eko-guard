import type { ReactNode } from 'react';

import type { ApiSourceStates } from '../../types';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  children: ReactNode;
  sources: ApiSourceStates;
  conflictCount?: number;
}

export function DashboardLayout({
  children,
  sources,
  conflictCount,
}: DashboardLayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 font-sans text-gray-800">
      <Sidebar sources={sources} conflictCount={conflictCount} />
      <main className="relative flex h-full flex-1 flex-col">
        <Header />
        {children}
      </main>
    </div>
  );
}
