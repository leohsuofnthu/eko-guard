/**
 * Accumulated impact: what else is happening around a permit.
 * All weights are heuristic and uncalibrated — surfaced in the UI as such.
 */

export type PressureSource = 'permit' | 'clearcut' | 'mining' | 'peat' | 'species';

export interface ImpactSettings {
  /** Only activity within this distance counts (linear fade to 0 at the edge). */
  radiusKm: number;
  /** Dated activity older than this is ignored. */
  windowYears: number;
}

export const DEFAULT_IMPACT_SETTINGS: ImpactSettings = { radiusKm: 3, windowYears: 10 };

/** The slider tops out here: accumulated impact is a local question, and the notice archive is dense. */
export const MAX_RADIUS_KM = 5;
/** Layers are fetched for the smallest of these boxes that covers the radius; the slider filters locally. */
export const FETCH_RADII_KM = [1, 3, 5] as const;
export function fetchRadiusFor(radiusKm: number): number {
  return FETCH_RADII_KM.find((r) => r >= radiusKm) ?? MAX_RADIUS_KM;
}
export const WINDOW_YEAR_OPTIONS = [1, 3, 5, 10, 15] as const;

export interface PressureSourceMeta {
  id: PressureSource;
  label: string;
  /** Dated sources lose weight with age: 0.5 ^ (age / halfLifeYears). */
  halfLifeYears: number | null;
  color: string;
  /** Where the data comes from and what it cannot tell you. */
  provenance: string;
}

export const PRESSURE_SOURCES: PressureSourceMeta[] = [
  {
    id: 'permit',
    label: 'Forest notices (2018 on)',
    halfLifeYears: 5,
    color: '#b45309',
    provenance: 'Valid and archived Metsaregister notices from 2018. A notice is intent, not proof of felling; suspended or annulled notices are not public.',
  },
  {
    id: 'clearcut',
    label: 'Clearcuts 2011–2016',
    halfLifeYears: 5,
    color: '#dc2626',
    provenance: 'Detected clearcuts 2011–2016 only; later cutting is not covered.',
  },
  {
    id: 'mining',
    label: 'Mining deposits / leases',
    halfLifeYears: null,
    color: '#6b7280',
    provenance: 'Registered deposits (counted at 30 %) and state leases (70 %); neither is proof that extraction has started.',
  },
  {
    id: 'peat',
    label: 'Peat extraction fields',
    halfLifeYears: null,
    color: '#7c3aed',
    provenance: 'Base-map fields; activity is not dated.',
  },
  {
    id: 'species',
    label: 'Protected species',
    halfLifeYears: 10,
    color: '#059669',
    provenance: 'Public sightings; exact sites of the most protected species (categories I–II) are hidden.',
  },
];

export const PRESSURE_SOURCE_BY_ID = Object.fromEntries(
  PRESSURE_SOURCES.map((s) => [s.id, s]),
) as Record<PressureSource, PressureSourceMeta>;

/** One item contributes at most this many hectare-equivalents (stops one big polygon dominating). */
export const MAX_ITEM_HA = 50;
/** Hectare-equivalents per distinct species (birds count extra: breeding sites). */
export const SPECIES_HA_EQ = 2;
export const BIRD_HA_EQ = 4;
/**
 * Each source gets its own sub-score from its density:
 *   density = weighted hectare-equivalents / (π r² / 3 in ha)   (π r² / 3 = a fully covered disc after linear distance fade)
 *   sub-score = 100 * (1 - exp(-density / scale))
 * Normalising by area keeps the score stable when the radius changes. `scale` is the density at
 * which a source alone reaches ~63. Chosen so the median Estonian stand scores near 50 for pressure.
 */
export const SOURCE_DENSITY_SCALE: Record<PressureSource, number> = {
  permit: 0.25,
  clearcut: 0.25,
  mining: 0.25,
  peat: 0.25,
  species: 0.15,
};

/**
 * Felling-type weight on a permit's area. Final and regeneration felling count in full; thinning
 * and sanitary felling count less. Heuristic: not verified against the legal code definitions.
 */
export const FELLING_WEIGHT: Record<string, number> = {
  LR: 1,
  AR: 1,
  VR: 1,
  TR: 1,
  HR: 0.4,
  RR: 0.4,
};
export const UNKNOWN_FELLING_WEIGHT = 0.7;

/**
 * Mining weights on the item's area. Neither source says whether extraction has started, so a registered deposit
 * counts a third as much as a same-size clearcut and a state lease 70 %. Heuristic, not verified against any source.
 * Peat fields are base-map extraction fields (already disturbed land) and keep full weight.
 */
export const MINING_DEPOSIT_WEIGHT = 0.3;
export const MINING_LEASE_WEIGHT = 0.7;

/** A protected bird record this close to the permit raises sensitivity to high (eagle zones are ~200 m). */
export const BIRD_FLAG_KM = 0.2;

export type Tier = 'high' | 'medium' | 'low';

/** Pressure is rated against Estonian forest: High = busier than this share of sampled stands. */
export const PRESSURE_HIGH_PERCENTILE = 90;
export const PRESSURE_MEDIUM_PERCENTILE = 60;
/**
 * With a satellite reading, pressure is the average of two percentiles: what has been approved nearby (notices etc.)
 * and how much forest is open now. Equal weights: neither source is validated against the other.
 */
export const SATELLITE_WEIGHT = 0.5;
/** Sensitivity goes up one level when the circle has less mature forest than all but this share of sampled circles. */
export const LOW_MATURE_FOREST_PERCENTILE = 10;
/**
 * Notices for final / regeneration felling that look old but still show trees on the satellite image lose weight:
 * the trees may have regrown or the cut never happened. Thinning notices (HR, RR) are not adjusted, they never
 * clear the ground. Notices newer than FRESH_NOTICE_MONTHS before the image keep full weight: they are about to be
 * cut, or were cut too recently for the image to show it.
 */
export const FINAL_FELLING_CODES = ['LR', 'AR', 'VR', 'TR'];
export const FRESH_NOTICE_MONTHS = 18;
/** Weight of an old final-felling notice whose polygon shows no open land at all. */
export const MIN_TREE_WEIGHT = 0.3;
/** Open share of the polygon at which the notice counts in full again. */
export const OPEN_FOR_FULL_WEIGHT = 0.5;
/** Fallback fixed cut-offs, used only when no national baseline is available. */
export const FALLBACK_HIGH_SCORE = 50;
export const FALLBACK_MEDIUM_SCORE = 25;
/** Sensitivity "medium" needs more than one stray record: this many distinct species, or a bird this close. */
export const SENSITIVITY_MEDIUM_SPECIES = 5;
export const SENSITIVITY_MEDIUM_BIRD_KM = 1;
