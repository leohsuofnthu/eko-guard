/**
 * Baselines the panel rates a permit against. The comparison group is other felling notices, not random forest:
 * notices sit where cutting is approved, so against random forest nearly every notice looks busy.
 *
 * Built from valid Metsaregister notices drawn at random (at least 3 km apart), scored with the same code the panel
 * uses, each notice's own polygon left out. The tool that built it sampled circles through the retired satellite
 * pipeline, so a rebuild needs a new sampler (see TODO.md).
 * `deciles["<radiusKm>|<windowYears>"]` holds the pressure score at P0, P10 … P100.
 */
export interface NationalBaseline {
  sampleSize: number;
  generated: string;
  radiiKm: number[];
  windowsYears: number[];
  deciles: Record<string, number[]>;
}

/** 63 random valid notices, built 2026-11-05; 3 radii x 5 look-back windows. */
export const NATIONAL_BASELINE: NationalBaseline | null = {
  sampleSize: 63,
  generated: '2026-11-05',
  radiiKm: [1, 3, 5],
  windowsYears: [1, 3, 5, 10, 15],
  deciles: {
    "1|1": [0, 10.2, 19.4, 23.6, 34, 38, 54, 55.4, 62.8, 71.8, 96],
    "1|3": [0, 22, 37.6, 45.6, 54, 58, 62, 65.8, 71.6, 76.8, 96],
    "1|5": [0, 28.6, 44.4, 55.2, 61, 65, 69, 73, 77, 84.8, 97],
    "1|10": [0, 38, 55, 61, 67.8, 74, 77, 79, 83.6, 87.8, 97],
    "1|15": [0, 41.6, 56.4, 62.2, 68.6, 75, 78, 80, 83.6, 87.8, 97],
    "3|1": [5, 9.2, 12, 14, 17, 18, 19.2, 22, 24.6, 27.8, 46],
    "3|3": [10, 16.4, 23.4, 26, 29, 32, 34, 35, 39, 46, 55],
    "3|5": [16, 22, 29.4, 34.2, 38, 39, 41, 45.4, 48, 54, 69],
    "3|10": [18, 27.2, 37.4, 43, 45.8, 48, 50.2, 54.4, 58, 62.4, 76],
    "3|15": [18, 28.4, 38.4, 43.6, 47, 49, 51, 55.4, 59, 63.6, 77],
    "5|1": [6, 9.2, 11, 12.6, 13, 15, 16, 17, 19, 21, 31],
    "5|3": [9, 17, 21.4, 24, 25, 28, 29.2, 31, 33, 35, 42],
    "5|5": [12, 22, 29.4, 31, 33, 35, 37, 38.4, 40, 44, 54],
    "5|10": [14, 27.4, 37.4, 39, 41, 44, 46, 48, 50, 54, 61],
    "5|15": [15, 29.2, 39, 40, 42, 45, 47, 49, 51.6, 55, 63],
  },
};
