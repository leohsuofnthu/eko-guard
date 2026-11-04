/** Metsaregister too_kood → display label (shared map + sidebar + engine). */
export const WORK_TYPE_LABELS = {
  LR: 'Lageraie (Clear-cutting)',
  HR: 'Harvendusraie (Thinning)',
  AR: 'Aegjärkne raie (Gradual felling)',
  VR: 'Veerraie (Edge felling)',
  TR: 'Trassiraie (Corridor clearing)',
  RR: 'Sanitaarraie (Sanitary felling)',
} as const;

export type WorkCode = keyof typeof WORK_TYPE_LABELS;

export const WORK_CODES: WorkCode[] = Object.keys(WORK_TYPE_LABELS) as WorkCode[];

/** Permits with missing / unknown too_kood */
export const OTHER_WORK_CODE = 'OTHER' as const;

export type WorkCodeFilterId = WorkCode | typeof OTHER_WORK_CODE;

export const ALL_WORK_CODE_FILTERS: WorkCodeFilterId[] = [
  ...WORK_CODES,
  OTHER_WORK_CODE,
];

export const DEFAULT_SELECTED_WORK_CODES: WorkCodeFilterId[] = [...ALL_WORK_CODE_FILTERS];

/** Map fill / safe stroke by work code (conflict uses red stroke in PermitsLayer). */
export const WORK_CODE_MAP_COLORS: Record<
  string,
  { fill: string; stroke: string }
> = {
  LR: { fill: '#be123c', stroke: '#881337' },
  HR: { fill: '#f59e0b', stroke: '#b45309' },
  AR: { fill: '#ea580c', stroke: '#c2410c' },
  VR: { fill: '#3b82f6', stroke: '#1d4ed8' },
  TR: { fill: '#a855f7', stroke: '#7e22ce' },
  RR: { fill: '#14b8a6', stroke: '#0f766e' },
};

export const UNKNOWN_WORK_CODE_COLORS = { fill: '#9ca3af', stroke: '#6b7280' };

export function resolveWorkCodeFilterId(workCode: string | undefined): WorkCodeFilterId {
  if (workCode && workCode in WORK_TYPE_LABELS) {
    return workCode as WorkCode;
  }
  return OTHER_WORK_CODE;
}

export function permitMatchesWorkCodeFilter(
  workCode: string | undefined,
  selected: ReadonlySet<WorkCodeFilterId>,
): boolean {
  if (selected.size === 0) return true;
  return selected.has(resolveWorkCodeFilterId(workCode));
}
