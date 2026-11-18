// "Around this permit": the evidence as a few short rows, number first, each in the colour it has on the map, plus one
// plain sentence. Built from the same numbers as the evidence list, never from its wording.
import type { OverlayKey } from '../config/basemaps';
import type { PressureSource, Tier } from '../config/accumulatedImpact';
import type { ScoredItem } from './accumulatedImpact';
import type { ContextReading } from './contextLayers';

export interface AroundRow {
  key: string;
  color: string;
  /** The big part: "1,147", "100%", "Inside". */
  value: string;
  label: string;
  /** What a tap shows on the map: a layer, optionally only some kinds of dot. */
  layer?: OverlayKey;
  sources?: PressureSource[];
}

export interface AroundInput {
  inRange: ScoredItem[];
  radiusKm: number;
  /** The look-back in years; notices are only public from 2018. */
  windowYears: number;
  /** The current year, for the "since 2018" wording. */
  year?: number;
  context: ContextReading | null;
  /** "Peatlands: Lemmätsi madalsoo" etc.: protected or designated areas the permit overlaps. */
  insideZones: string[];
  /** The decision sets no nesting-season condition although it should. */
  missingNestingCondition: boolean;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Same colours as the map dots and layers (PRESSURE_SOURCES and the context layers). */
export const AROUND_COLORS = {
  permit: '#b45309',
  clearcut: '#dc2626',
  extraction: '#7c3aed',
  inside: '#059669',
  nesting: '#e11d48',
  oldstands: '#f59e0b',
  species: '#db2777',
  water: '#0284c7',
};

/** The notice share of the circle: an upper end, since notices can overlap and edge ones count whole. */
export function noticeShare(inRange: ScoredItem[], radiusKm: number): number | null {
  const ha = inRange.filter((r) => r.item.source === 'permit').reduce((s, r) => s + r.item.areaHa, 0);
  return ha > 0 ? Math.min(1, ha / (Math.PI * radiusKm ** 2 * 100)) : null;
}

/** "in the last 3 years", or "since 2018" when the look-back reaches past the first public notices. */
export function noticeSpan(windowYears: number, year = new Date().getFullYear()): string {
  return year - windowYears <= 2018 ? 'since 2018' : `in the last ${windowYears} year${windowYears === 1 ? '' : 's'}`;
}

/** Rows in a fixed order: what is cut around it, what protects it, what lives there. Only rows with something to say. */
export function aroundRows(i: AroundInput): AroundRow[] {
  const rows: AroundRow[] = [];
  const count = (s: PressureSource) => i.inRange.filter((r) => r.item.source === s).length;
  const C = AROUND_COLORS;

  const notices = count('permit');
  if (notices) {
    const share = noticeShare(i.inRange, i.radiusKm) ?? 0;
    rows.push({
      key: 'permit',
      color: C.permit,
      value: notices.toLocaleString('en'),
      label: `felling notices ${noticeSpan(i.windowYears, i.year)} · up to ${pct(share)} of the area`,
      layer: 'dots',
      sources: ['permit'],
    });
  }
  const clearcuts = count('clearcut');
  if (clearcuts) {
    rows.push({ key: 'clearcut', color: C.clearcut, value: String(clearcuts), label: 'older clearcuts (2011–2016)', layer: 'dots', sources: ['clearcut'] });
  }
  const extraction = count('mining') + count('peat');
  if (extraction) {
    rows.push({ key: 'extraction', color: C.extraction, value: String(extraction), label: 'mining or peat sites', layer: 'dots', sources: ['mining', 'peat'] });
  }
  if (i.insideZones.length) {
    // "Woodland key habitats: VEP nr.205073" → "VEP nr.205073 (woodland key habitats)": the kind, not only a code.
    const names = i.insideZones.slice(0, 2).map((z) => {
      const [kind, ...rest] = z.split(':');
      const name = rest.join(':').trim();
      return name ? `${name} (${kind.trim().toLowerCase()})` : z;
    });
    const more = i.insideZones.length > 2 ? ` and ${i.insideZones.length - 2} more` : '';
    rows.push({ key: 'inside', color: C.inside, value: 'In', label: names.join(', ') + more });
  }
  const nesting = i.context?.nesting;
  if (nesting && nesting.redShare >= 0.1) {
    rows.push({
      key: 'nesting',
      color: C.nesting,
      value: pct(nesting.redShare),
      label: `in red nesting stands${i.missingNestingCondition ? ' · no nesting condition' : ''}`,
      layer: 'nesting',
    });
  }
  const old = i.context?.oldStands;
  if (old && old.conifer100 >= 0.1) {
    rows.push({ key: 'oldstands', color: C.oldstands, value: pct(old.conifer100), label: 'old pine or spruce (100+ years)', layer: 'oldstands' });
  }
  const species = count('species');
  if (species) {
    rows.push({ key: 'species', color: C.species, value: String(species), label: 'protected species records', layer: 'dots', sources: ['species'] });
  }
  const shore = (i.context?.seashore?.zones.length ?? 0) > 0 || (i.context?.water?.shoreShare ?? 0) > 0;
  if (shore) rows.push({ key: 'water', color: C.water, value: 'Shore', label: 'near a lake, river or sea-shore zone', layer: 'water' });
  return rows;
}

// Compared with other felling notices, so "low" means typical for a place where felling happens, never "quiet": a third of
// the forest under notices can still be typical.
const PRESSURE_WORDS: Record<Tier, string> = { high: 'Busy area', medium: 'Busier than usual', low: 'Typical for a felling area' };

/** One plain sentence from the rows: how busy it is, then where the permit sits. */
export function aroundSummary(rows: AroundRow[], pressure: Tier, share: number | null, scope?: { radiusKm: number; windowYears: number }): string {
  const amount =
    share == null
      ? ''
      : share >= 0.6
        ? 'more than half'
        : share >= 0.4
          ? 'almost half'
          : share >= 0.25
            ? 'about a third'
            : share >= 0.15
              ? 'about a fifth'
              : share >= 0.05
                ? 'a small part'
                : 'very little';
  const where0 = scope ? ` within ${scope.radiusKm} km` : '';
  const parts = [
    amount
      ? `${PRESSURE_WORDS[pressure]}: ${amount} of the forest${where0} around it is under felling notices.`
      : `${PRESSURE_WORDS[pressure]}.`,
  ];
  const inside = rows.find((r) => r.key === 'inside');
  if (inside) parts.push(`It overlaps ${inside.label}.`);
  const where: string[] = [];
  if (rows.some((r) => r.key === 'nesting')) where.push('in red nesting stands');
  if (rows.some((r) => r.key === 'oldstands')) where.push('on old pine or spruce');
  if (where.length) parts.push(`It lies ${where.join(', ')}.`);
  return parts.join(' ');
}
