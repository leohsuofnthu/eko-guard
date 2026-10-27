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

/** Pressure layers are fetched once at this radius; the slider filters locally. */
export const MAX_RADIUS_KM = 10;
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
    label: 'Other logging permits',
    halfLifeYears: 5,
    color: '#b45309',
    provenance: 'Metsaregister notices in the loaded window. A notice is intent, not proof of felling.',
  },
  {
    id: 'clearcut',
    label: 'Past clearcuts',
    halfLifeYears: 5,
    color: '#dc2626',
    provenance: 'Detected clearcuts 2011–2016 only; later cutting is not covered.',
  },
  {
    id: 'mining',
    label: 'Mining deposits / leases',
    halfLifeYears: null,
    color: '#6b7280',
    provenance: 'Registered deposits and state leases; not proof of extraction.',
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
 * which a source alone reaches ~63. Species are point records, so they use a looser scale.
 */
export const SOURCE_DENSITY_SCALE: Record<PressureSource, number> = {
  permit: 0.08,
  clearcut: 0.08,
  mining: 0.08,
  peat: 0.08,
  species: 0.15,
};

export type ImpactLevel = 'critical' | 'high' | 'medium' | 'low';

export function impactLevel(score: number): ImpactLevel {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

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

/** A protected bird record this close to the permit raises sensitivity to high (eagle zones are ~200 m). */
export const BIRD_FLAG_KM = 0.2;

export type Tier = 'high' | 'medium' | 'low';

export function pressureTier(score: number): Tier {
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}
