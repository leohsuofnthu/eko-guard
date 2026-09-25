import type { ReactNode } from 'react';

import type { WorkCodeFilterId } from '../../config/fellingTypes';
import type { DateWindowId, RegionId } from '../../config/regions';
import type { WatchSettings } from '../../hooks/useWatchAlerts';
import type { ApiSourceStates, HabitatLayerId } from '../../types';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  children: ReactNode;
  sources: ApiSourceStates;
  conflictCount?: number;
  activeLayers: HabitatLayerId[];
  onToggleLayer: (layerId: HabitatLayerId) => void;
  selectedWorkCodes: WorkCodeFilterId[];
  onToggleWorkCode: (code: WorkCodeFilterId) => void;
  regionId: RegionId;
  dateWindowId: DateWindowId;
  onRegionChange: (id: RegionId) => void;
  onDateWindowChange: (id: DateWindowId) => void;
  watch: WatchSettings;
  onWatchChange: (patch: Partial<WatchSettings>) => void;
  lastSyncedAt: number | null;
  onRefresh: () => void;
}

export function DashboardLayout({
  children,
  sources,
  conflictCount,
  activeLayers,
  onToggleLayer,
  selectedWorkCodes,
  onToggleWorkCode,
  regionId,
  dateWindowId,
  onRegionChange,
  onDateWindowChange,
  watch,
  onWatchChange,
  lastSyncedAt,
  onRefresh,
}: DashboardLayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 font-sans text-gray-800">
      <Sidebar
        sources={sources}
        conflictCount={conflictCount}
        activeLayers={activeLayers}
        onToggleLayer={onToggleLayer}
        selectedWorkCodes={selectedWorkCodes}
        onToggleWorkCode={onToggleWorkCode}
        regionId={regionId}
        dateWindowId={dateWindowId}
        onRegionChange={onRegionChange}
        onDateWindowChange={onDateWindowChange}
        watch={watch}
        onWatchChange={onWatchChange}
        lastSyncedAt={lastSyncedAt}
        onRefresh={onRefresh}
      />
      <main className="relative flex h-full flex-1 flex-col">
        <Header />
        {children}
      </main>
    </div>
  );
}
