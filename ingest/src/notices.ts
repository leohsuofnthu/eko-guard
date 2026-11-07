import { bbox as turfBbox, centroid } from '@turf/turf';

import type { Db } from './db';
import type { RegionTag } from './regions';
import { wfsAll } from './wfs';

export interface StandRow {
  notice_id: string; katastri_nr: string; eraldise_nr: number; register: 'valid' | 'archive';
  approved: string | null; valid_until: string | null; felling_type: string | null; area_ha: number | null; volume_m3: number | null;
  decision: string | null; owner: string | null; lon: number; lat: number; version: number | null;
  bbox_w: number; bbox_s: number; bbox_e: number; bbox_n: number;
}

const day = (v: unknown) => (v ? String(v).slice(0, 10) : null);
const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const PROPS = 'shape,teatise_nr,katastri_nr,eraldise_nr,pindala,too_kood,raiutav_maht,otsus,otsus_kinnitatud_kp,kinnistu_nimetus,metskond';

/** Stands of notices approved in [from, to] (YYYY-MM-DD, inclusive), from the valid and the archive layer; optionally only inside a box (w,s,e,n). */
export async function readStands(from: string, to: string, layers: ('valid' | 'archive')[] = ['valid', 'archive'], box?: [number, number, number, number]): Promise<StandRow[]> {
  const dates = `otsus_kinnitatud_kp >= '${from}T00:00:00Z' AND otsus_kinnitatud_kp <= '${to}T23:59:59Z'`;
  const cql = box ? `BBOX(shape,${box.join(',')},'EPSG:4326') AND ${dates}` : dates;
  const out = new Map<string, StandRow>();
  for (const reg of layers) {
    const name = reg === 'valid' ? 'teatis' : 'teatis_arhiiv';
    const props = PROPS + (reg === 'valid' ? ',kehtiv_kuni' : ',versioon');
    const feats = await wfsAll('metsaregister', `metsaregister:${name}`, { CQL_FILTER: cql, propertyName: props }, 1000, 'sys_id');
    for (const f of feats) {
      if (!f.geometry || !f.properties.teatise_nr) continue;
      const p = f.properties;
      const [lon, lat] = centroid(f).geometry.coordinates as [number, number];
      const [bw, bs, be, bn] = turfBbox(f);
      const row: StandRow = {
        notice_id: String(p.teatise_nr), katastri_nr: String(p.katastri_nr ?? ''), eraldise_nr: Number(p.eraldise_nr ?? 0), register: reg,
        approved: day(p.otsus_kinnitatud_kp), valid_until: day(p.kehtiv_kuni), felling_type: p.too_kood ?? null, area_ha: num(p.pindala), volume_m3: num(p.raiutav_maht),
        decision: p.otsus ?? null, owner: p.kinnistu_nimetus || p.metskond || null, lon, lat, version: num(p.versioon),
        bbox_w: bw, bbox_s: bs, bbox_e: be, bbox_n: bn,
      };
      const k = `${row.notice_id}|${row.katastri_nr}|${row.eraldise_nr}`;
      const old = out.get(k);
      // valid layer beats the archive; among archive versions the newest wins
      if (!old || (old.register === 'archive' && (reg === 'valid' || (row.version ?? 0) > (old.version ?? 0)))) out.set(k, row);
    }
  }
  return [...out.values()];
}

/** Upsert stands, then rebuild the touched notices from their stands and tag them with a region. */
export async function storeStands(db: Db, rows: StandRow[], tag: (lon: number, lat: number) => RegionTag | null): Promise<{ notices: number; untagged: number }> {
  if (!rows.length) return { notices: 0, untagged: 0 };
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const cols = ['notice_id', 'katastri_nr', 'eraldise_nr', 'register', 'approved', 'valid_until', 'felling_type', 'area_ha', 'volume_m3', 'decision', 'owner', 'lon', 'lat', 'version', 'bbox_w', 'bbox_s', 'bbox_e', 'bbox_n'] as const;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const values: unknown[] = [];
      const tuples = chunk.map((r, j) => { cols.forEach((k) => values.push(r[k])); return `(${cols.map((_, n) => `$${j * cols.length + n + 1}`).join(',')})`; });
      await c.query(
        `INSERT INTO stand (${cols.join(',')}) VALUES ${tuples.join(',')}
         ON CONFLICT (notice_id, katastri_nr, eraldise_nr) DO UPDATE SET register=EXCLUDED.register, approved=EXCLUDED.approved, valid_until=EXCLUDED.valid_until,
           felling_type=EXCLUDED.felling_type, area_ha=EXCLUDED.area_ha, volume_m3=EXCLUDED.volume_m3, decision=EXCLUDED.decision, owner=EXCLUDED.owner,
           lon=EXCLUDED.lon, lat=EXCLUDED.lat, version=EXCLUDED.version,
           bbox_w=EXCLUDED.bbox_w, bbox_s=EXCLUDED.bbox_s, bbox_e=EXCLUDED.bbox_e, bbox_n=EXCLUDED.bbox_n`,
        values,
      );
    }
    const ids = [...new Set(rows.map((r) => r.notice_id))];
    await c.query(
      `INSERT INTO notice (id, register, approved, valid_until, decision, types, area_ha, stands, lon, lat, owner)
       SELECT notice_id, CASE WHEN bool_or(register='valid') THEN 'valid' ELSE 'archive' END, min(approved), max(valid_until), min(decision),
              string_agg(DISTINCT felling_type, '+'), sum(area_ha), count(*), avg(lon), avg(lat), max(owner)
       FROM stand WHERE notice_id = ANY($1) GROUP BY notice_id
       ON CONFLICT (id) DO UPDATE SET register=EXCLUDED.register, approved=EXCLUDED.approved, valid_until=EXCLUDED.valid_until, decision=EXCLUDED.decision,
         types=EXCLUDED.types, area_ha=EXCLUDED.area_ha, stands=EXCLUDED.stands, lon=EXCLUDED.lon, lat=EXCLUDED.lat, owner=EXCLUDED.owner, updated_at=now()`,
      [ids],
    );
    let untagged = 0;
    const pts = await c.query('SELECT id, lon, lat FROM notice WHERE id = ANY($1)', [ids]);
    for (const p of pts.rows) {
      const t = tag(p.lon, p.lat);
      if (!t) { untagged++; continue; }
      await c.query('UPDATE notice SET akood=$2, okood=$3, mkood=$4 WHERE id=$1', [p.id, t.akood, t.okood, t.mkood]);
    }
    await c.query('COMMIT');
    return { notices: ids.length, untagged };
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
