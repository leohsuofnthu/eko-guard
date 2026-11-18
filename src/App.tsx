import { List, Map as MapIcon } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';

import { AlertPanel } from './components/alerts/AlertPanel';
import { PermitPanel } from './components/alerts/PermitPanel';
import { MAIN_TOUR, PERMIT_TOUR, Tour, shouldShowTour } from './components/brand/Tour';
import { useFocusAnalysis } from './hooks/useFocusAnalysis';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { MapErrorBoundary, MapView, SHAPES_FROM_ZOOM, type MapMode, type MapTab } from './components/map/MapContainer';
import {
  ALL_WORK_CODE_FILTERS,
  DEFAULT_SELECTED_WORK_CODES,
  type WorkCodeFilterId,
} from './config/fellingTypes';
import {
  DEFAULT_AUDIT_QUERY,
  REGION_PRESETS,
  type AuditQuery,
} from './config/regions';
import { useRankFeed } from './hooks/useRankFeed';
import { fetchAreaReport, type AreaReport } from './services/areaReport';
import { NO_FILTER, filterFeed, groupByPlace, rankBand } from './services/rankFeed';
import { useSpatialAudit } from './hooks/useSpatialAudit';
import {
  loadWatchSettings,
  useWatchAlerts,
  type WatchSettings,
} from './hooks/useWatchAlerts';
import {
  buildPermitRiskIndex,
  type HeatCluster,
} from './services/heatClusters';
import { applyHabitatLayerFilter, applyWorkCodeFilter, fetchPermitById } from './services/spatialEngine';
import { HABITAT_LAYER_IDS } from './config/habitatLayers';
import type { HabitatLayerId, PermitFeature } from './types';
import { DEFAULT_IMPACT_SETTINGS, type ImpactSettings } from './config/accumulatedImpact';

const DEFAULT_LAYERS: HabitatLayerId[] = [...HABITAT_LAYER_IDS];
const EMPTY_RISK = new Map<string, { score: number; level: string }>();

/** A deep link such as /?permit=50001249758 opens that notice. Only plain notice numbers are accepted. */
function linkedPermitId(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('permit');
    return id && /^\d{6,14}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [query, setQuery] = useState<AuditQuery>(DEFAULT_AUDIT_QUERY);
  // Alerts settings saved by earlier versions still apply; there is no control for them any more (Follow replaced it).
  const [watch] = useState<WatchSettings>(() => loadWatchSettings());
  const [activeLayers, setActiveLayers] = useState<HabitatLayerId[]>(DEFAULT_LAYERS);
  // "In protected areas" in the list: the map then shows only notices inside the chosen kinds of area.
  const [insideOnly, setInsideOnly] = useState(false);
  const [selectedWorkCodes, setSelectedWorkCodes] = useState<WorkCodeFilterId[]>(
    () => [...DEFAULT_SELECTED_WORK_CODES],
  );
  const [impactSettings, setImpactSettings] = useState<ImpactSettings>(DEFAULT_IMPACT_SETTINGS);
  const [focusPermitId, setFocusPermitId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [mapMode, setMapMode] = useState<MapMode>('overview');
  const [mapTab, setMapTab] = useState<MapTab>('first');
  // Phones show one thing at a time, the list first; a floating button switches to the map and back.
  const [phoneView, setPhoneView] = useState<'list' | 'map'>('list');
  // The map layer list, opened from its button, the map legend or the permit panel (which also shows the map on a phone).
  const [layersOpen, setLayersOpen] = useState(false);
  const showLayers = () => {
    setPhoneView('map');
    setLayersOpen(true);
  };
  const [activeCluster, setActiveCluster] = useState<HeatCluster | null>(null);
  const [linkedPermit, setLinkedPermit] = useState<PermitFeature | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkId] = useState(linkedPermitId);
  const [tourOpen, setTourOpen] = useState(() => shouldShowTour('cumulus.tour.done'));
  const [permitTourOpen, setPermitTourOpen] = useState(() => shouldShowTour('cumulus.tour.permit'));
  const [linkSettled, setLinkSettled] = useState(linkId == null);

  const {
    loading,
    enriching,
    progress,
    error,
    protectedZones,
    permits,
    permitCoverage,
    sources,
    refresh,
  } = useSpatialAudit(query, {
    pollMs: watch.enabled ? Math.max(watch.pollMinutes, 1) * 60_000 : null,
    // The national load (2,000 notice shapes and the protected areas, several MB) waits until something needs it: the
    // notice shapes, a county, or alerts. The list, the pins and a permit's own analysis load separately and fast.
    enabled: mapMode === 'detail' || mapTab === 'areas' || query.regionId !== 'estonia' || watch.enabled,
  });

  const { feed: rankFeed } = useRankFeed();
  // The area report, loaded once. It stays null where the file is not deployed, and the Areas tab is then not shown.
  const [areaReport, setAreaReport] = useState<AreaReport | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchAreaReport(controller.signal).then((r) => {
      if (!controller.signal.aborted) setAreaReport(r);
    });
    return () => controller.abort();
  }, []);
  // The places to pin on the national overview: the best-ranked ones, at most 30, without the ordinary tail.
  // The pins follow the list's switch and filters, so the map and the list always show the same places.
  const rankPins = useMemo(() => {
    if (!rankFeed) return [];
    const items = filterFeed(rankFeed.items, {
      ...NO_FILTER,
      insideOnly,
      workCodes: selectedWorkCodes.length === ALL_WORK_CODE_FILTERS.length ? null : new Set(selectedWorkCodes),
      zoneKinds: activeLayers.length === HABITAT_LAYER_IDS.length ? null : new Set(activeLayers),
    });
    return groupByPlace(items).filter((g) => rankBand(g.best.rank) !== 'later').slice(0, 30);
  }, [rankFeed, insideOnly, selectedWorkCodes, activeLayers]);

  // The checkboxes show the new choice at once; the map and lists follow the deferred copy a moment later.
  const deferredLayers = useDeferredValue(activeLayers);
  const deferredWorkCodes = useDeferredValue(selectedWorkCodes);

  // The area kinds only narrow anything in "In protected areas"; for "All risky" every kind counts.
  const effectiveLayers = insideOnly ? deferredLayers : DEFAULT_LAYERS;
  const habitatFiltered = useMemo(() => {
    if (!protectedZones || !permits) return null;
    return applyHabitatLayerFilter(protectedZones, permits, effectiveLayers);
  }, [protectedZones, permits, effectiveLayers]);

  const selectedWorkCodeSet = useMemo(
    () => new Set(deferredWorkCodes),
    [deferredWorkCodes],
  );

  const filtered = useMemo(() => {
    if (!habitatFiltered) return null;
    const byType = applyWorkCodeFilter(habitatFiltered, selectedWorkCodeSet);
    if (!insideOnly) return byType;
    const features = byType.permits.features.filter((f) => f.properties.status === 'conflict');
    return { ...byType, permits: { type: 'FeatureCollection' as const, features } };
  }, [habitatFiltered, selectedWorkCodeSet, insideOnly]);

  const riskIndex = useMemo(
    () => (filtered ? buildPermitRiskIndex(filtered.permits) : null),
    [filtered],
  );

  const criticalAlerts = useMemo(
    () => filtered?.alerts.filter((a) => a.severity === 'critical') ?? [],
    [filtered],
  );

  useWatchAlerts(criticalAlerts, watch);

  const region = REGION_PRESETS[query.regionId];

  // One analysis for the selected permit, shared by the map (ring, overlay, dots) and the side panel. Looked up before the
  // filters, so unticking its felling type or a habitat type never closes it or changes its verdict.
  const focusedFeature = useMemo(() => {
    if (!focusPermitId) return null;
    return (
      permits?.features.find((f) => f.properties.id === focusPermitId) ??
      (linkedPermit?.properties.id === focusPermitId ? linkedPermit : null)
    );
  }, [permits, focusPermitId, linkedPermit]);

  // Every loaded notice plus the linked one: the map builds its shapes from this once and the filters only hide some.
  const basePermits = useMemo(() => {
    if (!linkedPermit) return permits;
    if (!permits) return { type: 'FeatureCollection' as const, features: [linkedPermit] };
    if (permits.features.some((f) => f.properties.id === linkedPermit.properties.id)) return permits;
    return { ...permits, features: [...permits.features, linkedPermit] };
  }, [permits, linkedPermit]);

  // The map's notices, plus the linked one when it lies outside the loaded area or time window.
  const mapPermits = useMemo(() => {
    if (!linkedPermit) return filtered?.permits;
    if (!filtered) return { type: 'FeatureCollection' as const, features: [linkedPermit] };
    if (filtered.permits.features.some((f) => f.properties.id === linkedPermit.properties.id)) return filtered.permits;
    return { ...filtered.permits, features: [...filtered.permits.features, linkedPermit] };
  }, [filtered, linkedPermit]);
  // The verdict always uses every habitat type: the left-hand checkboxes shape the overview, not one permit's assessment.
  const analysis = useFocusAnalysis(focusedFeature, impactSettings, protectedZones, HABITAT_LAYER_IDS);
  const showPermitPanel = mapMode === 'detail' && focusedFeature != null;

  // Back from a permit: close it and, for the national view, fly the map back out to the overview.
  // Back from a permit: close it and fly out to the chosen area; zoom then brings the pins back.
  const [homeToken, setHomeToken] = useState(0);
  const backToList = () => {
    setFocusPermitId(null);
    setHomeToken((t) => t + 1);
    // Set the view the zoom rule would give the area we fly back to (pins for the whole country): when the map was
    // hidden on a phone it never zoomed in, so no zoom change would switch it back.
    setMapMode(REGION_PRESETS[query.regionId].zoom >= SHAPES_FROM_ZOOM ? 'detail' : 'overview');
  };

  const enterDetailOnPermit = (permitId: string) => {
    setPhoneView('list'); // on a phone, a chosen permit opens in the full-screen panel
    setActiveCluster(null);
    setMapMode('detail');
    setFocusPermitId(permitId);
    setFocusToken((t) => t + 1);
  };

  // A notice from the ranked list can lie outside what the map loaded (the cap, another window): fetch it, as a link does.
  const handleFocusAlert = (permitId: string) => {
    if (permits?.features.some((f) => f.properties.id === permitId)) {
      enterDetailOnPermit(permitId);
      return;
    }
    fetchPermitById(permitId).then((f) => {
      if (!f) {
        setLinkError(`Notice ${permitId} was not found in the Metsaregister.`);
        return;
      }
      setLinkedPermit(f);
      enterDetailOnPermit(permitId);
    });
  };

  // The search box: a notice number opens that permit (fetched if the map has not loaded it); a place or protected area opens the
  // best-ranked open notice that matches, ignoring case and Estonian letters (so "voru" finds Võru).
  const handleSearch = (query: string): string | null => {
    const digits = query.replace(/\s/g, '');
    if (/^\d{6,}$/.test(digits)) {
      handleFocusAlert(digits);
      return null;
    }
    const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold(query.trim());
    // Villages, municipalities, counties, and the protected areas a notice lies in (people search for "Haanja", a park).
    const hits = (rankFeed?.items ?? []).filter((i) => [i.place, i.county ?? '', ...i.inside].some((t) => fold(t).includes(q)));
    if (!hits.length) return `No open notice in the list matches "${query}". Try a notice number (500…).`;
    const best = hits.reduce((a, b) => (b.rank > a.rank ? b : a));
    handleFocusAlert(best.id);
    return null;
  };

  const handleToggleWorkCode = (code: WorkCodeFilterId) => {
    setSelectedWorkCodes((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev; // at least one type stays on: an empty choice used to show everything
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const handleToggleLayer = (layerId: HabitatLayerId) => {
    setActiveLayers((prev) => {
      if (prev.includes(layerId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== layerId);
      }
      return [...prev, layerId];
    });
  };

  useEffect(() => {
    setFocusPermitId(null);
    setActiveCluster(null);
    setMapMode(query.regionId === 'estonia' ? 'overview' : 'detail');
  }, [query.regionId]);

  // Open the notice named in the link, once, after the region effect above has reset the view.
  useEffect(() => {
    const id = linkId;
    if (!id) return;
    let live = true;
    fetchPermitById(id).then((f) => {
      if (!live) return;
      setLinkSettled(true);
      if (!f) {
        setLinkError(`Notice ${id} was not found in the Metsaregister.`);
        return;
      }
      setLinkedPermit(f);
      setActiveCluster(null);
      setMapMode('detail');
      setFocusPermitId(id);
      setFocusToken((t) => t + 1);
    });
    return () => {
      live = false;
    };
  }, [linkId]);

  // Keep the address bar in step with the open notice, so the page can be copied as a link.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (focusPermitId) url.searchParams.set('permit', focusPermitId);
      else if (!linkSettled) return; // the linked notice is still loading: leave the link alone
      else url.searchParams.delete('permit');
      window.history.replaceState(null, '', url);
    } catch {
      /* an address bar we cannot write to is not a problem */
    }
  }, [focusPermitId, linkSettled]);

  return (
    <>
    {/* No welcome screen: the list shows at once, and the three-step tour orients first-time visitors. */}
    {tourOpen && !linkId ? <Tour steps={MAIN_TOUR} storageKey="cumulus.tour.done" onDone={() => setTourOpen(false)} /> : null}
    {/* The permit view's own short tour, the first time a permit opens (after the main tour). */}
    {!tourOpen && permitTourOpen && showPermitPanel && analysis.around ? (
      <Tour steps={PERMIT_TOUR} storageKey="cumulus.tour.permit" onDone={() => setPermitTourOpen(false)} />
    ) : null}
    <DashboardLayout sources={sources} onSearch={handleSearch}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <button
          type="button"
          onClick={() => setPhoneView((v) => (v === 'list' ? 'map' : 'list'))}
          className="fixed bottom-5 left-1/2 z-[1100] inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-fog-900 px-4 py-2.5 text-small font-semibold text-white shadow-float lg:hidden"
        >
          {phoneView === 'list' ? <MapIcon className="h-4 w-4" /> : <List className="h-4 w-4" />}
          {phoneView === 'list' ? 'Map' : 'List'}
        </button>
        {linkError ? (
          <div role="alert" className="absolute left-1/2 top-3 z-[1200] -translate-x-1/2 rounded-lg bg-white px-4 py-2 text-body text-red-700 shadow">
            {linkError}
          </div>
        ) : null}
        {error && !filtered ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-fog-100 px-6 text-center">
            <p className="text-red-600">Failed to load spatial data: {error}</p>
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg bg-brand-600 px-4 py-2 text-body font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : (
          <MapErrorBoundary>
          <MapView
            mode={mapMode}
            onModeChange={setMapMode}
            protectedZones={filtered?.protectedZones}
            permits={mapPermits}
            basePermits={basePermits}
            baseZones={protectedZones}
            activeLayers={effectiveLayers}
            pins={rankPins}
            riskById={riskIndex?.byId ?? EMPTY_RISK}
            activeCluster={activeCluster}
            onSelectCluster={setActiveCluster}
            onSelectPermitFromCluster={enterDetailOnPermit}
            focusPermitId={focusPermitId}
            focusToken={focusToken}
            onSelectPermit={handleFocusAlert}
            impactSettings={impactSettings}
            analysis={analysis}
            onClearFocus={() => setFocusPermitId(null)}
            mapCenter={region.center}
            mapZoom={region.zoom}
            regionKey={query.regionId}
            loading={loading}
            enriching={enriching}
            progress={progress}
            homeToken={homeToken}
            areas={areaReport?.areas}
            tab={mapTab}
            onTabChange={setMapTab}
            dateWindowId={query.dateWindowId}
            onDateWindowChange={(dateWindowId) => setQuery((q) => ({ ...q, dateWindowId }))}
            permitCoverage={permitCoverage}
            layersOpen={layersOpen}
            onLayersOpenChange={setLayersOpen}
            phoneHidden={phoneView === 'list'}
          />
          </MapErrorBoundary>
        )}

        {showPermitPanel ? (
          <PermitPanel
            analysis={analysis}
            settings={impactSettings}
            onSettingsChange={setImpactSettings}
            onBack={backToList}
            areas={areaReport}
            phoneHidden={phoneView === 'map'}
            onShowLayers={showLayers}
          />
        ) : (
          <AlertPanel
            focusedPermitId={focusPermitId}
            onFocusAlert={handleFocusAlert}
            feed={rankFeed}
            areas={areaReport}
            phoneHidden={phoneView === 'map'}
            shared={{
              insideOnly,
              onInsideOnly: setInsideOnly,
              workCodes: selectedWorkCodes,
              onToggleWorkCode: handleToggleWorkCode,
              zoneKinds: activeLayers,
              onToggleZoneKind: handleToggleLayer,
              onReset: () => {
                setSelectedWorkCodes([...DEFAULT_SELECTED_WORK_CODES]);
                setActiveLayers(DEFAULT_LAYERS);
              },
            }}
          />
        )}
      </div>
    </DashboardLayout>
    </>
  );
}
