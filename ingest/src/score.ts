import './shim'; // must come first: app services call relative /api URLs

import { centroid } from '@turf/turf';

import { DEFAULT_IMPACT_SETTINGS, FELLING_WEIGHT, UNKNOWN_FELLING_WEIGHT, fetchRadiusFor } from '../../src/config/accumulatedImpact';
import { assessImpact, computeAccumulatedImpact, crossesNestingPeak } from '../../src/services/accumulatedImpact';
import { fetchContext, readContext } from '../../src/services/contextLayers';
import { designationConcentration } from '../../src/services/designationConcentration';
import { fetchPressureNear, type PressureItem } from '../../src/services/pressureLayers';
import { fetchProtectedZonesAround } from '../../src/services/spatialEngine';
import type { Db } from './db';
import { loadPermit } from './permitFeature';
import { computeTriage, concentrationPoints, insideZoneLabels, isMissingNestingCondition } from '../../src/services/triageRank';
import { wfs } from './wfs';

/** Bump when a scoring rule changes: every notice is then scored again by the next run. */
export const SCORE_VERSION = 'v3';
export const RADIUS_KM = 3;
export const WINDOW_YEARS = 10;

/** Designated areas around a point, from the app's own code (one fetch per 0.1 degree cell, shared by the notices in it). */
const zonesNear = (lon: number, lat: number) => fetchProtectedZonesAround(lon, lat) as Promise<{ zones: any[]; failed: string[] }>;

/**
 * Neighbouring notices from our own copy, shaped like the live ones. The live code counts a notice once, by its
 * number, so one item per notice here too (its largest stand).
 */
export async function dbNoticeItems(db: Db, lon: number, lat: number, boxKm: number, excludeId: string): Promise<PressureItem[]> {
  const dLat = boxKm / 111, dLon = boxKm / (111 * Math.cos((lat * Math.PI) / 180));
  const r = await db.query(
    `SELECT DISTINCT ON (notice_id) notice_id, approved::text AS approved, felling_type, area_ha, lon, lat, bbox_w, bbox_s, bbox_e, bbox_n
     FROM stand WHERE lon BETWEEN $1 AND $2 AND lat BETWEEN $3 AND $4 AND notice_id <> $5
     ORDER BY notice_id, area_ha DESC NULLS LAST`,
    [lon - dLon, lon + dLon, lat - dLat, lat + dLat, excludeId],
  );
  return r.rows.map((x) => {
    const code = x.felling_type ?? '';
    return {
      source: 'permit', label: `Notice ${x.notice_id} (${code || '?'}) ${String(x.approved ?? '').slice(0, 4)}`, lon: x.lon, lat: x.lat,
      box: [x.bbox_w ?? x.lon, x.bbox_s ?? x.lat, x.bbox_e ?? x.lon, x.bbox_n ?? x.lat], areaHa: x.area_ha == null ? 0 : Number(x.area_ha),
      year: x.approved ? Number(String(x.approved).slice(0, 4)) : null, id: x.notice_id, weight: FELLING_WEIGHT[code] ?? UNKNOWN_FELLING_WEIGHT,
      date: x.approved ?? null, code,
    } as PressureItem;
  });
}

export { concentrationPoints, extraPoints } from '../../src/services/triageRank';

export interface ScoreOptions {
  /** Fetch the neighbouring notices from the public layers, as the map does, instead of from our copy. For comparison only. */
  live?: boolean;
  /** Do not write the result. */
  dry?: boolean;
}

export async function scoreNotice(db: Db, id: string, opts: ScoreOptions = {}) {
  const focus = await loadPermit(id);
  if (!focus) throw new Error('notice geometry not found in the register');
  const [lon, lat] = centroid(focus).geometry.coordinates as [number, number];
  const settings = { ...DEFAULT_IMPACT_SETTINGS, radiusKm: RADIUS_KM, windowYears: WINDOW_YEARS };
  const boxKm = fetchRadiusFor(RADIUS_KM);
  const sig = AbortSignal.timeout(90_000);
  const [pressure, context, zonesRead, near] = await Promise.all([
    fetchPressureNear(lon, lat, boxKm, sig, opts.live ? [] : ['permit']), fetchContext(lon, lat, RADIUS_KM, sig), zonesNear(lon, lat), opts.live ? Promise.resolve([] as PressureItem[]) : dbNoticeItems(db, lon, lat, boxKm, id),
  ]);
  if (zonesRead.failed.length >= 7) throw new Error('designated areas could not be read'); // not a quiet "nothing found"
  const zones = zonesRead.zones;
  const items = [...pressure.items, ...near];
  const impact = computeAccumulatedImpact(focus, items, settings);
  const ctx = readContext(focus, context, RADIUS_KM, focus.properties.reason);
  const asOf = Number(focus.properties.approvedAtMs) || Date.now(); // a fresh notice: now; an old one: replayed as of its approval
  const conc = designationConcentration(focus, { type: 'FeatureCollection', features: zones } as any, items, boxKm, asOf);
  const a = assessImpact(focus, impact, settings, { failed: pressure.failed, truncated: pressure.truncated }, null, false, ctx, conc);

  const insideList = insideZoneLabels(focus, zones);
  const missingCondition = isMissingNestingCondition(focus, ctx);
  const cond = ctx.decision.condition;
  const spans = crossesNestingPeak(focus.properties.approvedAtMs, focus.properties.validUntilMs);
  const clearFelling = /LR/.test(String(focus.properties.workCode ?? ''));
  const triage = computeTriage({ sensitivity: a.sensitivity, pressure: a.pressure, insideZones: insideList, missingCondition, clearFelling, concentration: conc.zones, oldStands: ctx.oldStands, seashore: ctx.seashore });
  const rank = triage.rank, concentration = concentrationPoints(conc.zones), inside = insideList;
  const detail = {
    concentration: conc.zones, concentration_points: concentration, concentration_not_measured: conc.tooLarge,
    old_stands: ctx.oldStands ?? null, near_shore_zones: ctx.seashore?.zones ?? null, extra_signals_read: !!(ctx.oldStands && ctx.seashore),
    inside, red_share: ctx.nesting?.redShare ?? null, protected_share: ctx.nesting?.protectedShare ?? null,
    decision: cond ? { kind: cond.kind, text: cond.text } : null, decision_loaded: !!focus.properties.reason, spans_nesting_season: spans,
    missing_condition: missingCondition, clear_felling: clearFelling, nearby_notices_from_db: near.length,
    failed: [...pressure.failed, ...context.failed, ...zonesRead.failed.map((l) => `zones:${l}`)], truncated: [...pressure.truncated, ...context.truncated],
  };
  if (opts.dry) return { id, rank, tier: a.pressure, sensitivity: a.sensitivity, score: impact.score, percentile: a.pressurePercentile, nearby: items.filter((i) => i.source === 'permit').length, inside: inside.length, missing: missingCondition, clear: clearFelling, conc: concentration, old: ctx.oldStands?.conifer100 ?? null, shore: ctx.seashore?.zones.length ?? null, concDetail: conc.zones.map((z) => `${z.name}: ${Math.round(z.share2018 * 100)}% since 2018, ${Math.round(z.share6m * 100)}% last 6 mo, ${z.n90} notices/90d`) };
  await db.query(
    `INSERT INTO score (notice_id, version, status, error, scored_at, radius_km, window_years, pressure_tier, pressure_percentile, pressure_score,
                        sensitivity, sensitivity_reasons, facts, gaps, action, days_left, rank_score, detail)
     VALUES ($1,$2,'ok',NULL,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (notice_id) DO UPDATE SET version=EXCLUDED.version, status='ok', error=NULL, scored_at=now(), radius_km=EXCLUDED.radius_km, window_years=EXCLUDED.window_years,
       pressure_tier=EXCLUDED.pressure_tier, pressure_percentile=EXCLUDED.pressure_percentile, pressure_score=EXCLUDED.pressure_score, sensitivity=EXCLUDED.sensitivity,
       sensitivity_reasons=EXCLUDED.sensitivity_reasons, facts=EXCLUDED.facts, gaps=EXCLUDED.gaps, action=EXCLUDED.action, days_left=EXCLUDED.days_left,
       rank_score=EXCLUDED.rank_score, detail=EXCLUDED.detail`,
    [id, SCORE_VERSION, RADIUS_KM, WINDOW_YEARS, a.pressure, a.pressurePercentile, impact.score, a.sensitivity, JSON.stringify(a.sensitivityReasons), JSON.stringify(a.facts),
     JSON.stringify(a.gaps), a.action, a.daysLeftToDispute, rank, JSON.stringify(detail)],
  );
  return { id, rank, tier: a.pressure, sensitivity: a.sensitivity, score: impact.score, percentile: a.pressurePercentile, nearby: items.filter((i) => i.source === 'permit').length, inside: inside.length, missing: missingCondition, clear: clearFelling, conc: concentration, old: ctx.oldStands?.conifer100 ?? null, shore: ctx.seashore?.zones.length ?? null, concDetail: conc.zones.map((z) => `${z.name}: ${Math.round(z.share2018 * 100)}% since 2018, ${Math.round(z.share6m * 100)}% last 6 mo, ${z.n90} notices/90d`) };
}

export interface BatchOptions { ids?: string[]; limit?: number; since?: string; mkood?: string; concurrency?: number; log?: (s: string) => void }

/** Score notices that have no current score (or a failed one older than an hour), newest first. */
export async function scoreBatch(db: Db, o: BatchOptions = {}) {
  const log = o.log ?? (() => {});
  const where: string[] = [`(s.notice_id IS NULL OR s.version <> $1 OR (s.status <> 'ok' AND s.scored_at < now() - interval '1 hour'))`];
  const args: unknown[] = [SCORE_VERSION];
  if (o.ids?.length) { args.push(o.ids); where.push(`n.id = ANY($${args.length})`); }
  if (o.since) { args.push(o.since); where.push(`n.approved >= $${args.length}`); }
  if (o.mkood) { args.push(o.mkood); where.push(`n.mkood = $${args.length}`); }
  args.push(o.limit ?? 1000);
  const todo = (await db.query(`SELECT n.id FROM notice n LEFT JOIN score s ON s.notice_id = n.id WHERE ${where.join(' AND ')} ORDER BY n.approved DESC NULLS LAST LIMIT $${args.length}`, args)).rows.map((r) => r.id as string);
  let ok = 0, failed = 0, next = 0;
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? 3, todo.length) }, async () => {
    while (next < todo.length) {
      const id = todo[next++];
      try { await scoreNotice(db, id); ok++; }
      catch (e) {
        failed++;
        await db.query(
          `INSERT INTO score (notice_id, version, status, error) VALUES ($1,$2,'error',$3)
           ON CONFLICT (notice_id) DO UPDATE SET status='error', error=EXCLUDED.error, scored_at=now()`, [id, SCORE_VERSION, String((e as Error).message ?? e).slice(0, 300)]);
      }
      if ((ok + failed) % 25 === 0) log(`scored ${ok + failed}/${todo.length}`);
    }
  }));
  await countyPercentiles(db);
  return { queued: todo.length, ok, failed };
}

/** Pressure compared with the notice's own county over the last 3 years (0 = least, 100 = most). */
export async function countyPercentiles(db: Db) {
  await db.query(
    `UPDATE score s SET county_percentile = x.p FROM (
       SELECT s2.notice_id, round(100 * percent_rank() OVER (PARTITION BY n.mkood ORDER BY s2.pressure_score))::int AS p
       FROM score s2 JOIN notice n ON n.id = s2.notice_id
       WHERE s2.status = 'ok' AND n.approved >= current_date - interval '3 years') x
     WHERE s.notice_id = x.notice_id`);
}

/** The short list for a county (or the country) over the last days: what to look at first. */
export async function topNotices(db: Db, o: { mkood?: string; days?: number; limit?: number } = {}) {
  const args: unknown[] = [o.days ?? 7, o.limit ?? 10];
  let w = `n.approved >= current_date - $1::int AND s.status = 'ok'`;
  if (o.mkood) { args.push(o.mkood); w += ` AND n.mkood = $3`; }
  return (await db.query(
    `SELECT n.id, n.approved::text, n.types, round(n.area_ha,1)::float AS area_ha, c.name AS county, st.name AS settlement, s.rank_score::float AS rank,
            s.pressure_tier, s.sensitivity, s.county_percentile, s.days_left, s.detail->'inside' AS inside, (s.detail->>'missing_condition')::bool AS missing_condition
     FROM notice n JOIN score s ON s.notice_id = n.id LEFT JOIN county c ON c.mkood = n.mkood LEFT JOIN settlement st ON st.akood = n.akood
     WHERE ${w} ORDER BY s.rank_score DESC, n.area_ha DESC NULLS LAST LIMIT $2`, args)).rows;
}
