/**
 * Baselines the panel rates a permit against. The comparison group is other felling notices, not random forest:
 * notices sit where cutting is approved, so against random forest nearly every notice looks busy.
 *
 * Built from valid Metsaregister notices drawn at random (at least 3 km apart), scored with the same code the panel
 * uses, each notice's own polygon left out. Rebuild with `python pipeline/baseline.py` and
 * `npx tsx scripts/buildWeightedBaseline.ts` (see README) when the scoring, the layers, the model or the imagery year change.
 * `deciles["<radiusKm>|<windowYears>"]` holds the pressure score at P0, P10 … P100.
 */
export interface NationalBaseline {
  sampleSize: number;
  generated: string;
  /** Only for baselines that use satellite results: the imagery year they were built on. */
  imageryYear?: number;
  radiiKm: number[];
  windowsYears: number[];
  deciles: Record<string, number[]>;
}

/** 63 random valid notices, built 2026-11-05; records only (no satellite), 3 radii x 5 look-back windows. */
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

/**
 * The same idea for what the satellite sees, around the same kind of circle:
 * `open` = share of forest (at the 2020–23 height survey) that is now open land;
 * `matureOfCircle` = share of the whole circle that is mature forest now.
 * Deciles P0, P10 … P100 per radius ("1", "3", "5").
 */
export interface ObservedBaseline {
  sampleSize: number;
  generated: string;
  /** Year of the satellite images the samples were measured on. A scene from another year is not compared with it. */
  imageryYear: number;
  radiiKm: number[];
  open: Record<string, number[]>;
  matureOfCircle: Record<string, number[]>;
}

/** 63 random valid notices measured on summer 2026 Sentinel-2 scenes. */
export const OBSERVED_BASELINE: ObservedBaseline | null = {
  sampleSize: 63,
  generated: '2026-11-05',
  imageryYear: 2026,
  radiiKm: [1, 3, 5],
  open: {
    "1": [0.0132, 0.0496, 0.0877, 0.1057, 0.1134, 0.1182, 0.1402, 0.1722, 0.2027, 0.2499, 0.4229],
    "3": [0.0298, 0.0712, 0.0903, 0.1058, 0.1179, 0.1317, 0.1444, 0.1491, 0.1755, 0.1865, 0.304],
    "5": [0.0359, 0.0768, 0.0915, 0.1095, 0.1187, 0.1287, 0.1396, 0.1465, 0.1609, 0.184, 0.2652],
  },
  matureOfCircle: {
    "1": [0.065, 0.2584, 0.2859, 0.3221, 0.3602, 0.3994, 0.4776, 0.5293, 0.5765, 0.6343, 0.7679],
    "3": [0.1823, 0.2455, 0.2804, 0.3054, 0.3211, 0.3668, 0.4057, 0.4491, 0.4969, 0.5576, 0.7377],
    "5": [0.1756, 0.2366, 0.2774, 0.3004, 0.3359, 0.357, 0.3797, 0.4169, 0.4654, 0.5049, 0.7184],
  },
};

/**
 * Notice-pressure deciles for the same circles, scored the way the panel scores them once the satellite check has
 * re-weighted old final-felling notices (see FINAL_FELLING_CODES). Used only for a scene from `imageryYear`.
 */
export const WEIGHTED_BASELINE: NationalBaseline | null = {
  sampleSize: 63,
  generated: '2026-11-05',
  imageryYear: 2026,
  radiiKm: [1, 3, 5],
  windowsYears: [1, 3, 5, 10, 15],
  deciles: {
    "1|1": [0, 10.2, 19.4, 23.6, 34, 38, 54, 55.4, 62.8, 71.8, 96],
    "1|3": [0, 21.2, 35, 44.6, 53, 57, 60.2, 63.8, 69.8, 76, 96],
    "1|5": [0, 26.2, 42.6, 54, 59, 63, 67.2, 71.4, 76, 81, 97],
    "1|10": [0, 36.2, 53.4, 60, 64.6, 72, 75.2, 78, 82, 85.8, 97],
    "1|15": [0, 37.6, 54.2, 61, 64.8, 73, 76.2, 78, 82.6, 85.8, 97],
    "3|1": [5, 9.2, 12, 14, 17, 17, 19.2, 22, 24.6, 27.8, 46],
    "3|3": [10, 15.2, 21.4, 24.6, 27, 29, 32, 34, 37.6, 44.8, 51],
    "3|5": [16, 21, 28, 32, 35, 37, 40, 42, 46, 51.8, 63],
    "3|10": [17, 25.2, 36, 40, 43, 45, 48, 50.4, 55, 59.6, 70],
    "3|15": [17, 27.2, 37, 40.6, 44, 46, 49, 52, 56.6, 61.6, 71],
    "5|1": [6, 9, 11, 12, 13, 15, 16, 17, 19, 21, 31],
    "5|3": [9, 16, 19.4, 22, 23.8, 26, 28, 30, 32, 34, 39],
    "5|5": [11, 20.2, 26.4, 29, 31, 33, 35, 36.4, 39, 42, 48],
    "5|10": [13, 26.4, 34.4, 37.6, 38.8, 40, 42.2, 45, 48, 52, 56],
    "5|15": [13, 28.2, 35, 38.6, 39.8, 41, 44, 46.4, 50, 52.8, 57],
  },
};
