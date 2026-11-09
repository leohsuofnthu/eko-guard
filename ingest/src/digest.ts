// The weekly list: the few notices worth opening first, in plain words, each with a link to the map.
// Only notices that can still be challenged are listed. Reads the stored scores; run `score` first.
import { WORK_TYPE_LABELS } from '../../src/config/fellingTypes';
import type { Db } from './db';

const PLATFORM_URL = (process.env.PLATFORM_URL ?? 'https://eko-guard-live.vercel.app').replace(/\/$/, '');
const link = (id: string) => `${PLATFORM_URL}/?permit=${encodeURIComponent(id)}`;

export interface DigestOptions { mkood?: string; days?: number; limit?: number }

export interface Row {
  id: string; approved: string; types: string | null; area_ha: number | null;
  lat: number | null; lon: number | null;
  county: string | null; municipality: string | null; settlement: string | null;
  rank: number; sensitivity: string | null; reasons: unknown; days_left: number | null;
  clear_felling: boolean | null; spans_nesting_season: boolean | null; missing_condition: boolean | null;
  inside: unknown; shore: unknown; conifer100: number | null; concentration_points: number | null;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function typeName(code: string | null): string {
  if (!code) return 'felling';
  return code.split(/[ ,]+/).filter(Boolean).map((c) => (WORK_TYPE_LABELS as Record<string, string>)[c]?.replace(/^.*\((.*)\)$/, '$1') ?? c).join(' + ');
}

/** The reasons, in the order a reader needs them. Every line comes from a stored fact; nothing is invented. */
export function reasonsFor(r: Row): string[] {
  const out: string[] = [];
  const inside = strings(r.inside);
  if (inside.length) out.push(`Inside ${inside.join('; ')}.`);
  if (r.spans_nesting_season && r.missing_condition) {
    out.push('Cutting can run through the bird nesting season (15 Apr to 15 Jul), and the decision text has no nesting-season condition.');
  }
  const shore = strings(r.shore);
  if (shore.length) out.push(`Near the sea shore: ${shore.join(', ')}.`);
  if ((r.concentration_points ?? 0) > 0) out.push('Sits in an area that is already densely covered by notices.');
  if ((r.conifer100 ?? 0) >= 0.5) out.push(`About ${Math.round((r.conifer100 ?? 0) * 100)}% is old conifer forest (100 years or more).`);
  for (const s of strings(r.reasons)) out.push(s.endsWith('.') ? s : `${s}.`);
  return out;
}

export interface Coverage { notices: number; scored: number; open: number }

/**
 * The scored notices of a window that can still be challenged, highest rank first, plus how many of the window's notices
 * are scored at all. Shared by the weekly list and the feed the map reads, so both say the same thing.
 */
export async function loadRanked(db: Db, o: { mkood?: string; days?: number } = {}): Promise<{ cov: Coverage; placeName: string; rows: Row[] }> {
  const days = o.days ?? 30;
  const args: unknown[] = [days];
  let w = `n.approved >= current_date - $1::int`;
  if (o.mkood) { args.push(o.mkood); w += ` AND n.mkood = $2`; }

  const cov = (await db.query(
    `SELECT count(*)::int AS notices, count(*) FILTER (WHERE s.status = 'ok')::int AS scored,
            count(*) FILTER (WHERE s.status = 'ok' AND s.days_left > 0)::int AS open
     FROM notice n LEFT JOIN score s ON s.notice_id = n.id WHERE ${w}`, args)).rows[0] as Coverage;

  const placeName = o.mkood
    ? ((await db.query(`SELECT name FROM county WHERE mkood = $1`, [o.mkood])).rows[0]?.name as string | undefined) ?? o.mkood
    : 'all of Estonia';

  const rows = (await db.query(
    `SELECT n.id, n.approved::text, n.types, round(n.area_ha,1)::float AS area_ha, n.lat::float AS lat, n.lon::float AS lon,
            c.name AS county, m.name AS municipality, st.name AS settlement,
            s.rank_score::float AS rank, s.sensitivity, s.sensitivity_reasons AS reasons, s.days_left,
            (s.detail->>'clear_felling')::bool AS clear_felling,
            (s.detail->>'spans_nesting_season')::bool AS spans_nesting_season,
            (s.detail->>'missing_condition')::bool AS missing_condition,
            s.detail->'inside' AS inside, s.detail->'near_shore_zones' AS shore,
            (s.detail->'old_stands'->>'conifer100')::float AS conifer100,
            (s.detail->>'concentration_points')::float AS concentration_points
     FROM notice n JOIN score s ON s.notice_id = n.id
     LEFT JOIN county c ON c.mkood = n.mkood LEFT JOIN municipality m ON m.okood = n.okood LEFT JOIN settlement st ON st.akood = n.akood
     WHERE ${w} AND s.status = 'ok' AND s.days_left > 0
     ORDER BY s.rank_score DESC, n.area_ha DESC NULLS LAST LIMIT 20000`, args)).rows as Row[];

  return { cov, placeName, rows };
}

export async function digest(db: Db, o: DigestOptions = {}): Promise<string> {
  const days = o.days ?? 30;
  const limit = o.limit ?? 10;
  const { cov, placeName, rows } = await loadRanked(db, { mkood: o.mkood, days });

  const lines: string[] = [];
  lines.push(`# Look at these first: ${placeName}`);
  lines.push('');
  lines.push(`Notices approved in the last ${days} days that can still be challenged, highest look-first rank first. Made ${new Date().toISOString().slice(0, 10)}.`);
  lines.push('');
  lines.push(`**Coverage:** ${cov.notices} notices approved in the window, ${cov.scored} scored, ${cov.open} still open to challenge. ` +
    (cov.scored < cov.notices ? `${cov.notices - cov.scored} ${cov.notices - cov.scored === 1 ? 'is' : 'are'} not scored yet and cannot appear below.` : 'All are scored.'));
  lines.push('');
  lines.push('**How to read this:** the order is a work list, not a measure of risk and not a finding that a notice is unlawful. ' +
    'The point values behind it are untuned first guesses (checked against 20 notices from 3 disputes: it flags crowded protected areas well, but missed most of a forest challenged for eagle and woodpecker habitat, which no public layer shows). The days left are an estimate: the Code of Administrative Court Procedure (§ 46) gives 30 days from notification, ' +
    'and whether the clock for someone who was not notified runs from approval or from publication was left open in a 2022 court order (Tallinn Administrative Court, case 3-22-160). ' +
    'Confirm the real date before relying on it. Open the map link to see the evidence.');
  lines.push('');

  if (!rows.length) {
    lines.push(cov.scored === 0 ? 'Nothing is scored in this window yet. Run `score` first.' : 'No scored notice in this window is still open to challenge.');
    return lines.join('\n') + '\n';
  }

  // Notices in the same village are usually neighbouring plots with the same story: list the place once, with every notice under it.
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = [r.settlement, r.municipality].filter(Boolean).join(', ') || r.county || 'unknown place';
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  // `rows` is sorted by rank, so each group's first notice is its highest and groups come out in rank order.
  [...groups.entries()].slice(0, Math.max(1, Math.min(limit, 50))).forEach(([place, g], i) => {
    const best = g[0];
    const ha = Math.round(g.reduce((s, r) => s + (r.area_ha ?? 0), 0) * 10) / 10;
    const soonest = Math.min(...g.map((r) => r.days_left ?? Infinity));
    lines.push(`## ${i + 1}. ${place}`);
    lines.push(g.length === 1
      ? `${best.area_ha ?? '?'} ha, ${typeName(best.types)}, approved ${best.approved}. About **${best.days_left} days** left to challenge. Look-first rank ${best.rank}.`
      : `**${g.length} notices**, ${ha} ha in total. The soonest challenge window closes in about **${soonest} days**. Highest look-first rank ${best.rank}.`);
    lines.push('');
    if (g.length > 1) lines.push(`Reasons for the highest-ranked notice (${best.id}); the others nearby may differ, so open each:`);
    const why = reasonsFor(best);
    if (why.length) for (const w2 of why) lines.push(`- ${w2}`);
    else lines.push('- No single strong signal; ranked on the combined facts.');
    lines.push('');
    for (const r of g.slice(0, 8)) {
      lines.push(`- Notice ${r.id}: ${r.area_ha ?? '?'} ha, ${typeName(r.types)}, ${r.days_left} days left, rank ${r.rank}. ${link(r.id)}`);
    }
    if (g.length > 8) lines.push(`- ...and ${g.length - 8} more in this place.`);
    lines.push('');
  });
  return lines.join('\n');
}
