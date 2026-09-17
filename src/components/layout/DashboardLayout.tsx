import type { ReactNode } from 'react';

import type { ApiSourceStates, HabitatLayerId } from '../../types';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  children: ReactNode;
  sources: ApiSourceStates;
  conflictCount?: number;
  activeLayers: HabitatLayerId[];
  onToggleLayer: (layerId: HabitatLayerId) => void;
}

export function DashboardLayout({
  children,
  sources,
  conflictCount,
  activeLayers,
  onToggleLayer,
}: DashboardLayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 font-sans text-gray-800">
      <Sidebar
        sources={sources}
        conflictCount={conflictCount}
        activeLayers={activeLayers}
        onToggleLayer={onToggleLayer}
      />
      <main className="relative flex h-full flex-1 flex-col">
        <Header />
        {children}
      </main>
    </div>
  );
}
