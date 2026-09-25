import { centroid, distance } from '@turf/turf';
import type { Feature, Point } from 'geojson';

import { HABITAT_LAYER_BY_ID, habitatLayerLabels } from '../config/habitatLayers';
import type {
  HabitatLayerId,
  PermitCollection,
  PermitFeature,
  PermitProperties,
} from '../types';

export type OwnershipType = 'state' | 'private' | 'company' | 'unknown';
export type HarmRiskLevel = 'critical' | 'high' | 'medium' | 'low';

const NEARBY_KM = 3;
const VALIDITY_DAYS = 730; // ~2 years
const DISPUTE_DAYS = 30;
const ACTION_WINDOW_DAYS = 10;
const MS_DAY = 86_400_000;

export interface PermitTimeline {
  approvedAtMs: number | null;
  validUntilMs: number | null;
  daysSinceApproval: number | null;
  daysUntilExpiry: number | null;
  daysLeftToDispute: number | null;
  inActionWindow: boolean;
  disputeOpen: boolean;
  expired: boolean;
}

export interface CumulativeContext {
  nearbyCount: number;
  nearbyConflictCount: number;
  radiusKm: number;
  nearbyIds: string[];
}

export interface AreaPatternFeatures {
  nearbyCount: number;
  radiusKm: number;
  clearCutShare: number;
  habitatOverlapShare: number;
  nearbyVolumeM3: number;
  disputeOpenShare: number;
}

export interface HarmScorecard {
  level: HarmRiskLevel;
  score: number;
  summary: string;
  factors: { id: string; label: string; points: number; detail: string }[];
  timeline: PermitTimeline;
  cumulative: CumulativeContext;
  ownership: OwnershipType;
  drainageRisk: boolean;
  plannedOnlyNote: string;
  /** Heuristic neighborhood pressure (ML-ready features; not a trained model). */
  patternScore: number;
  patternLevel: HarmRiskLevel;
  patternSummary: string;
  patternFeatures: AreaPatternFeatures;
  patternHeuristicNote: string;
}

export function inferOwnership(applicant: string): OwnershipType {
  const a = applicant.toLowerCase();
  if (
    /\brmk\b/.test(a) ||
    /state forest/.test(a) ||
    /riigimets/.test(a) ||
    /metskond/.test(a) ||
    /keskkonnaamet/.test(a)
  ) {
    return 'state';
  }
  if (
    /\bas\b/.test(a) ||
    /\bo[uü]\b/.test(a) ||
    /\btü\b/.test(a) ||
    /company/.test(a) ||
    /osaühing/.test(a) ||
    /aktsiaselts/.test(a)
  ) {
    return 'company';
  }
  if (/private|eraomand|omanik/.test(a)) return 'private';
  // Heuristic: named person-like short strings without org markers → private
  if (applicant && !/unknown|cadastral/i.test(applicant) && applicant.length < 40) {
    return 'private';
  }
  return 'unknown';
}

export function buildTimeline(
  permit: PermitProperties,
  now = Date.now(),
): PermitTimeline {
  const approvedAtMs = permit.approvedAtMs ?? null;
  let validUntilMs: number | null = null;
  if (permit.validUntil) {
    const t = new Date(permit.validUntil).getTime();
    if (!Number.isNaN(t)) validUntilMs = t;
  }
  if (validUntilMs == null && approvedAtMs != null) {
    validUntilMs = approvedAtMs + VALIDITY_DAYS * MS_DAY;
  }

  const daysSinceApproval =
    approvedAtMs != null
      ? Math.floor((now - approvedAtMs) / MS_DAY)
      : null;
  const daysUntilExpiry =
    validUntilMs != null
      ? Math.ceil((validUntilMs - now) / MS_DAY)
      : null;
  const daysLeftToDispute =
    approvedAtMs != null
      ? Math.max(0, DISPUTE_DAYS - Math.floor((now - approvedAtMs) / MS_DAY))
      : null;

  return {
    approvedAtMs,
    validUntilMs,
    daysSinceApproval,
    daysUntilExpiry,
    daysLeftToDispute,
    inActionWindow:
      daysSinceApproval != null &&
      daysSinceApproval >= 0 &&
      daysSinceApproval <= ACTION_WINDOW_DAYS,
    disputeOpen: daysLeftToDispute != null && daysLeftToDispute > 0,
    expired: daysUntilExpiry != null && daysUntilExpiry < 0,
  };
}

function permitCentroid(feature: PermitFeature): Feature<Point> | null {
  try {
    return centroid(feature);
  } catch {
    return null;
  }
}

export function computeCumulative(
  focus: PermitFeature,
  all: PermitCollection,
  radiusKm = NEARBY_KM,
): CumulativeContext {
  return scanNeighborhood(focus, all, radiusKm, Date.now()).cumulative;
}

function hasDrainageSignal(permit: PermitProperties): boolean {
  const layers = permit.conflictLayers ?? [];
  if (layers.includes('peatlands')) return true;
  const reason = (permit.reason ?? '').toLowerCase();
  return /kuivendus|drainage|kraav|ditch|soo/.test(reason);
}

function isClearCut(permit: PermitProperties): boolean {
  if (permit.workCode === 'LR') return true;
  return /lageraie|clear-?cut/i.test(permit.type);
}

function hasHabitatOverlap(permit: PermitProperties): boolean {
  return (
    permit.status === 'conflict' ||
    (permit.conflictLayers != null && permit.conflictLayers.length > 0)
  );
}

function disputeOpenForPermit(
  permit: PermitProperties,
  now: number,
): boolean {
  const approvedAtMs = permit.approvedAtMs ?? null;
  if (approvedAtMs == null) return false;
  const days = Math.floor((now - approvedAtMs) / MS_DAY);
  return days >= 0 && days <= DISPUTE_DAYS;
}

interface NeighborhoodScan {
  cumulative: CumulativeContext;
  clearCutNearby: number;
  habitatNearby: number;
  volumeM3: number;
  disputeOpenNearby: number;
}

function scanNeighborhood(
  focus: PermitFeature,
  all: PermitCollection,
  radiusKm: number,
  now: number,
): NeighborhoodScan {
  const origin = permitCentroid(focus);
  if (!origin) {
    return {
      cumulative: {
        nearbyCount: 0,
        nearbyConflictCount: 0,
        radiusKm,
        nearbyIds: [],
      },
      clearCutNearby: 0,
      habitatNearby: 0,
      volumeM3: 0,
      disputeOpenNearby: 0,
    };
  }

  const nearbyIds: string[] = [];
  let nearbyConflictCount = 0;
  let clearCutNearby = 0;
  let habitatNearby = 0;
  let volumeM3 = 0;
  let disputeOpenNearby = 0;

  for (const other of all.features) {
    if (other.properties.id === focus.properties.id) continue;
    const c = permitCentroid(other);
    if (!c) continue;
    const km = distance(origin, c, { units: 'kilometers' });
    if (km > radiusKm) continue;

    nearbyIds.push(other.properties.id);
    const props = other.properties;
    if (props.status === 'conflict') nearbyConflictCount += 1;
    if (isClearCut(props)) clearCutNearby += 1;
    if (hasHabitatOverlap(props)) habitatNearby += 1;
    volumeM3 += props.volumeM3 ?? 0;
    if (disputeOpenForPermit(props, now)) disputeOpenNearby += 1;
  }

  return {
    cumulative: {
      nearbyCount: nearbyIds.length,
      nearbyConflictCount,
      radiusKm,
      nearbyIds: nearbyIds.slice(0, 8),
    },
    clearCutNearby,
    habitatNearby,
    volumeM3,
    disputeOpenNearby,
  };
}

const PATTERN_HEURISTIC_NOTE =
  'Neighborhood pressure from nearby notifications (heuristic features). A future ML model trained on outcomes can replace this score; it is not a black-box model today.';

function buildAreaPattern(
  scan: NeighborhoodScan,
): Pick<
  HarmScorecard,
  'patternScore' | 'patternLevel' | 'patternSummary' | 'patternFeatures'
> {
  const { cumulative, clearCutNearby, habitatNearby, volumeM3, disputeOpenNearby } =
    scan;
  const n = cumulative.nearbyCount;
  const radiusKm = cumulative.radiusKm;

  const features: AreaPatternFeatures = {
    nearbyCount: n,
    radiusKm,
    clearCutShare: n > 0 ? clearCutNearby / n : 0,
    habitatOverlapShare: n > 0 ? habitatNearby / n : 0,
    nearbyVolumeM3: volumeM3,
    disputeOpenShare: n > 0 ? disputeOpenNearby / n : 0,
  };

  if (n === 0) {
    return {
      patternScore: 8,
      patternLevel: 'low',
      patternSummary:
        'No other notifications within range — isolated site, low neighborhood pressure.',
      patternFeatures: features,
    };
  }

  let score =
    Math.min(22, 4 + n * 3) +
    Math.min(20, cumulative.nearbyConflictCount * 10) +
    features.clearCutShare * 18 +
    features.habitatOverlapShare * 18 +
    Math.min(15, (volumeM3 / 2000) * 15) +
    features.disputeOpenShare * 12;

  score = Math.min(100, Math.round(score));
  const level = levelFromScore(score);

  const summary =
    level === 'critical' || level === 'high'
      ? `Elevated area pattern (${score}/100): ${n} nearby notification(s), ${Math.round(features.clearCutShare * 100)}% clear-cut share, ~${Math.round(volumeM3)} m³ combined volume in ${radiusKm} km.`
      : `Moderate neighborhood pattern (${score}/100) — ${n} nearby permit(s) within ${radiusKm} km; monitor cumulative landscape change.`;

  return {
    patternScore: score,
    patternLevel: level,
    patternSummary: summary,
    patternFeatures: features,
  };
}

function levelFromScore(score: number): HarmRiskLevel {
  if (score >= 70) return 'critical';
  if (score >= 45) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

/**
 * Environmental harm / risk scorecard for planned logging (not verified harvest).
 */
export function buildHarmScorecard(
  focus: PermitFeature,
  all: PermitCollection,
  now = Date.now(),
): HarmScorecard {
  const permit = focus.properties;
  const timeline = buildTimeline(permit, now);
  const neighborhood = scanNeighborhood(focus, all, NEARBY_KM, now);
  const cumulative = neighborhood.cumulative;
  const areaPattern = buildAreaPattern(neighborhood);
  const ownership = permit.ownership ?? inferOwnership(permit.applicant);
  const drainageRisk = hasDrainageSignal(permit);
  const layers: HabitatLayerId[] = permit.conflictLayers ?? [];
  const factors: HarmScorecard['factors'] = [];
  let score = 0;

  if (permit.status === 'conflict' || layers.length > 0) {
    const pts = 28;
    score += pts;
    factors.push({
      id: 'spatial',
      label: 'Protected habitat intersection',
      points: pts,
      detail: layers.length
        ? `Overlaps ${habitatLayerLabels(layers)}${
            permit.overlapPercent != null
              ? ` (~${permit.overlapPercent}%)`
              : ''
          }`
        : 'Spatial conflict flagged',
    });
  }

  for (const id of layers) {
    if (id === 'birds') continue; // counted below for species factor
    const def = HABITAT_LAYER_BY_ID[id];
    if (!def) continue;
    const pts = Math.min(def.harmBoost, 10);
    score += pts;
    factors.push({
      id: `layer-${id}`,
      label: def.label,
      points: pts,
      detail: permit.conflictZoneName ?? def.source,
    });
  }

  if (layers.includes('birds')) {
    const pts = 12;
    score += pts;
    factors.push({
      id: 'species',
      label: 'Protected bird / SPA layer',
      points: pts,
      detail: permit.conflictZoneName ?? 'EELIS bird area',
    });
  }

  if (drainageRisk) {
    const pts = 14;
    score += pts;
    factors.push({
      id: 'drainage',
      label: 'Drainage / peatland sensitivity',
      points: pts,
      detail: layers.includes('peatlands')
        ? 'Peatland layer intersection — hydrology risk'
        : 'Decision text mentions drainage / soo',
    });
  }

  if (isClearCut(permit)) {
    const pts = 12;
    score += pts;
    factors.push({
      id: 'felling',
      label: 'Clear-cutting (lageraie)',
      points: pts,
      detail: permit.type,
    });
  }

  if (cumulative.nearbyCount > 0) {
    const pts = Math.min(
      20,
      4 + cumulative.nearbyCount * 2 + cumulative.nearbyConflictCount * 4,
    );
    score += pts;
    factors.push({
      id: 'cumulative',
      label: 'Cumulative nearby permits',
      points: pts,
      detail: `${cumulative.nearbyCount} other notification(s) within ${cumulative.radiusKm} km (${cumulative.nearbyConflictCount} also conflicting)`,
    });
  }

  if (timeline.disputeOpen && timeline.daysLeftToDispute != null) {
    const pts =
      timeline.daysLeftToDispute <= 7
        ? 10
        : timeline.inActionWindow
          ? 8
          : 4;
    score += pts;
    factors.push({
      id: 'timeline',
      label: 'Dispute / action window',
      points: pts,
      detail: `${timeline.daysLeftToDispute}d left of ~${DISPUTE_DAYS}d challenge window${
        timeline.inActionWindow
          ? `; within ${ACTION_WINDOW_DAYS}d post-approval action window`
          : ''
      }`,
    });
  } else if (timeline.daysLeftToDispute === 0) {
    factors.push({
      id: 'timeline-closed',
      label: 'Dispute window likely closed',
      points: 0,
      detail: `>~${DISPUTE_DAYS} days since approval — urgency shifts to board review / other remedies`,
    });
  }

  if (ownership === 'state') {
    const pts = 3;
    score += pts;
    factors.push({
      id: 'ownership',
      label: 'State / RMK-linked applicant',
      points: pts,
      detail: permit.applicant,
    });
  } else if (ownership === 'company') {
    const pts = 4;
    score += pts;
    factors.push({
      id: 'ownership',
      label: 'Company applicant',
      points: pts,
      detail: permit.applicant,
    });
  } else if (ownership === 'private') {
    factors.push({
      id: 'ownership',
      label: 'Private ownership (heuristic)',
      points: 0,
      detail: `${permit.applicant} — private owners often lower logging intensity; verify`,
    });
  }

  score = Math.min(100, score);
  const level = levelFromScore(score);

  const summary =
    level === 'critical' || level === 'high'
      ? `Elevated planned-logging risk (${score}/100): habitat pressure${
          cumulative.nearbyCount ? ' plus nearby notifications' : ''
        }${drainageRisk ? ' and drainage/peat sensitivity' : ''}.`
      : `Moderate/low planned-logging risk (${score}/100) under current layers — still verify Natura screening and site rules.`;

  return {
    level,
    score,
    summary,
    factors,
    timeline,
    cumulative,
    ownership,
    drainageRisk,
    plannedOnlyNote:
      'Based on approved notifications (Metsaregister), not confirmed harvest. No register of actual logging is available yet.',
    ...areaPattern,
    patternHeuristicNote: PATTERN_HEURISTIC_NOTE,
  };
}

/** Rule harm scorecard + area-pattern heuristic in one call. */
export function buildHybridRisk(
  focus: PermitFeature,
  all: PermitCollection,
  now = Date.now(),
): { scorecard: HarmScorecard } {
  return { scorecard: buildHarmScorecard(focus, all, now) };
}

export function ownershipLabel(o: OwnershipType): string {
  switch (o) {
    case 'state':
      return 'State / RMK';
    case 'private':
      return 'Private';
    case 'company':
      return 'Company';
    default:
      return 'Unknown';
  }
}
