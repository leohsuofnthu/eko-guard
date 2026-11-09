import type { ReactNode } from 'react';

import type { WorkCodeFilterId } from '../../config/fellingTypes';
import type { DateWindowId, RegionId } from '../../config/regions';
import type { WatchSettings } from '../../hooks/useWatchAlerts';
import type { ApiSourceStates, HabitatLayerId, PermitCoverage } from '../../types';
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
  permitCoverage?: PermitCoverage | null;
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
  permitCoverage,
  onRegionChange,
  onDateWindowChange,
  watch,
  onWatchChange,
  lastSyncedAt,
  onRefresh,
}: DashboardLayoutProps) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fog-50 font-sans text-fog-800 lg:flex-row">
      <Sidebar
        sources={sources}
        conflictCount={conflictCount}
        activeLayers={activeLayers}
        onToggleLayer={onToggleLayer}
        selectedWorkCodes={selectedWorkCodes}
        onToggleWorkCode={onToggleWorkCode}
        regionId={regionId}
        dateWindowId={dateWindowId}
        permitCoverage={permitCoverage}
        onRegionChange={onRegionChange}
        onDateWindowChange={onDateWindowChange}
        watch={watch}
        onWatchChange={onWatchChange}
        lastSyncedAt={lastSyncedAt}
        onRefresh={onRefresh}
      />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
