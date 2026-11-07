// Read-only questions over the stored copy. Used by the MCP server; no network, no writes.
import type { Db } from './db';

export interface Area { kind: 'county' | 'municipality'; code: string; name: string; county?: string }

/** Find a county or municipality by name (case-insensitive, prefix or exact). Counties win ties. */
export async function findArea(db: Db, name: string): Promise<{ area?: Area; others: string[] }> {
  const q = name.trim().toLowerCase().replace(/\s*(maakond|vald|linn|county|parish|municipality)$/i, '');
  const c = await db.query(`SELECT mkood AS code, name FROM county WHERE lower(name) = $1 OR lower(replace(name,' maakond','')) = $1 ORDER BY name`, [q]);
  if (c.rows[0]) return { area: { kind: 'county', ...c.rows[0] }, others: [] };
  const m = await db.query(
    `SELECT m.okood AS code, m.name, c.name AS county FROM municipality m JOIN county c ON c.mkood = m.mkood
     WHERE lower(m.name) = $1 OR lower(m.name) LIKE $1 || '%' OR lower(m.name) LIKE '%' || $1 || '%'
     ORDER BY (lower(m.name) = $1) DESC, (lower(m.name) LIKE $1 || '%') DESC, m.name LIMIT 6`, [q]);
  if (!m.rows.length) return { others: [] };
  return { area: { kind: 'municipality', ...m.rows[0] }, others: m.rows.slice(1).map((r) => `${r.name} (${r.county})`) };
}

const areaClause = (a: Area | undefined, idx: number) => (a ? (a.kind === 'county' ? ` AND n.mkood = $${idx}` : ` AND n.okood = $${idx}`) : '');

/** How fresh and how complete the copy is, for the window asked about. Every answer carries this. */
export async function coverage(db: Db, area: Area | undefined, days: number) {
  const args: unknown[] = [days]; if (area) args.push(area.code);
  const r = (await db.query(
    `SELECT count(*)::int AS notices, count(s.notice_id) FILTER (WHERE s.status = 'ok')::int AS scored,
            count(s.notice_id) FILTER (WHERE s.status <> 'ok')::int AS failed, max(n.approved)::text AS newest
     FROM notice n LEFT JOIN score s ON s.notice_id = n.id WHERE n.approved >= current_date - $1::int${areaClause(area, 2)}`, args)).rows[0];
  const run = (await db.query(`SELECT kind, to_date::text, finished_at::text FROM run WHERE status = 'done' ORDER BY id DESC LIMIT 1`)).rows[0];
  return { ...r, unscored: r.notices - r.scored - r.failed, last_load: run ?? null };
}

export interface RankOptions { area?: Area; days?: number; limit?: number; minSensitivity?: 'low' | 'medium' | 'high'; onlyMissingCondition?: boolean }

export async function rankNotices(db: Db, o: RankOptions = {}) {
  const args: unknown[] = [o.days ?? 7, Math.min(o.limit ?? 15, 50)];
  let w = `n.approved >= current_date - $1::int AND s.status = 'ok'`;
  if (o.area) { args.push(o.area.code); w += areaClause(o.area, 3); }
  if (o.minSensitivity) w += ` AND s.sensitivity = ANY(${o.minSensitivity === 'high' ? `ARRAY['high']` : o.minSensitivity === 'medium' ? `ARRAY['medium','high']` : `ARRAY['low','medium','high']`})`;
  if (o.onlyMissingCondition) w += ` AND (s.detail->>'missing_condition')::bool`;
  return (await db.query(
    `SELECT n.id, n.approved::text, n.valid_until::text, n.types, round(n.area_ha,1)::float AS area_ha, n.stands, n.owner, n.lat, n.lon,
            c.name AS county, m.name AS municipality, st.name AS settlement,
            s.rank_score::float AS rank, s.pressure_tier, s.pressure_percentile, s.county_percentile, s.sensitivity,
            s.sensitivity_reasons AS why, s.gaps, s.action, s.days_left,
            s.detail->'inside' AS inside, (s.detail->>'missing_condition')::bool AS missing_condition,
            (s.detail->>'spans_nesting_season')::bool AS spans_nesting_season, (s.detail->>'clear_felling')::bool AS clear_felling
     FROM notice n JOIN score s ON s.notice_id = n.id
     LEFT JOIN county c ON c.mkood = n.mkood LEFT JOIN municipality m ON m.okood = n.okood LEFT JOIN settlement st ON st.akood = n.akood
     WHERE ${w} ORDER BY s.rank_score DESC, n.area_ha DESC NULLS LAST LIMIT $2`, args)).rows;
}

export async function regionSummary(db: Db, area: Area | undefined, days: number) {
  const args: unknown[] = [days]; if (area) args.push(area.code);
  const base = `FROM notice n LEFT JOIN score s ON s.notice_id = n.id AND s.status = 'ok' WHERE n.approved >= current_date - $1::int${areaClause(area, 2)}`;
  const [tot, tiers, sens, byMuni] = await Promise.all([
    db.query(`SELECT count(*)::int AS notices, round(coalesce(sum(n.area_ha),0))::int AS area_ha,
              count(*) FILTER (WHERE n.types ~ 'LR')::int AS clear_felling,
              count(*) FILTER (WHERE (s.detail->>'missing_condition')::bool)::int AS missing_nesting_condition,
              count(*) FILTER (WHERE s.notice_id IS NOT NULL AND (s.detail->>'spans_nesting_season')::bool)::int AS spans_nesting_season ${base}`, args),
    db.query(`SELECT s.pressure_tier AS k, count(*)::int AS n ${base} AND s.notice_id IS NOT NULL GROUP BY 1`, args),
    db.query(`SELECT s.sensitivity AS k, count(*)::int AS n ${base} AND s.notice_id IS NOT NULL GROUP BY 1`, args),
    db.query(`SELECT coalesce(m.name,'(untagged)') AS municipality, count(*)::int AS notices, round(sum(n.area_ha))::int AS area_ha
              FROM notice n LEFT JOIN municipality m ON m.okood = n.okood WHERE n.approved >= current_date - $1::int${areaClause(area, 2)}
              GROUP BY 1 ORDER BY sum(n.area_ha) DESC NULLS LAST LIMIT 8`, args),
  ]);
  const toMap = (r: { rows: { k: string; n: number }[] }) => Object.fromEntries(r.rows.map((x) => [x.k, x.n]));
  return { totals: tot.rows[0], pressure_tiers: toMap(tiers), sensitivity: toMap(sens), largest_municipalities: byMuni.rows };
}
