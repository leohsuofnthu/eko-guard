import { Pool } from 'pg';

import type { Regions } from './regions';
import { SCHEMA } from './schema';

export type Db = Pool;

export function connect(url = process.env.DATABASE_URL): Db {
  if (!url) throw new Error('Set DATABASE_URL, e.g. postgres://user:pass@host:5432/dbname');
  return new Pool({ connectionString: url, max: 4 });
}

export const migrate = (db: Db) => db.query(SCHEMA);

export async function saveRegions(db: Db, r: Regions) {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    for (const x of r.counties) await c.query('INSERT INTO county (mkood,name) VALUES ($1,$2) ON CONFLICT (mkood) DO UPDATE SET name=EXCLUDED.name', [x.mkood, x.name]);
    for (const x of r.municipalities) await c.query('INSERT INTO municipality (okood,mkood,name) VALUES ($1,$2,$3) ON CONFLICT (okood) DO UPDATE SET mkood=EXCLUDED.mkood,name=EXCLUDED.name', [x.okood, x.mkood, x.name]);
    for (const x of r.settlements) await c.query('INSERT INTO settlement (akood,okood,name,geom) VALUES ($1,$2,$3,$4) ON CONFLICT (akood) DO UPDATE SET okood=EXCLUDED.okood,name=EXCLUDED.name,geom=EXCLUDED.geom', [x.akood, x.okood, x.name, JSON.stringify(x.geometry)]);
    await c.query(`INSERT INTO meta (key,value) VALUES ('regions_export',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [r.exported ?? '']);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}

export async function loadRegions(db: Db): Promise<Pick<Regions, 'counties' | 'municipalities' | 'settlements'>> {
  const [c, m, s] = await Promise.all([
    db.query('SELECT mkood, name FROM county'),
    db.query('SELECT okood, mkood, name FROM municipality'),
    db.query('SELECT akood, okood, name, geom FROM settlement ORDER BY akood'),
  ]);
  return { counties: c.rows, municipalities: m.rows, settlements: s.rows.map((r) => ({ akood: r.akood, okood: r.okood, name: r.name, geometry: r.geom })) };
}
