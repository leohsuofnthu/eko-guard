import { type Db, loadRegions } from './db';
import { readStands, storeStands } from './notices';
import { buildTagger } from './regions';

export const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export async function taggerFromDb(db: Db) {
  const r = await loadRegions(db);
  if (!r.settlements.length) throw new Error('No regions in the database yet: run the "regions" command first.');
  return buildTagger(r);
}

/** Load one date range inside a logged run. Safe to repeat: stands are upserted. */
export async function loadRange(db: Db, tag: ReturnType<typeof buildTagger>, from: string, to: string, kind = 'load') {
  const run = (await db.query('INSERT INTO run (kind, from_date, to_date) VALUES ($1,$2,$3) RETURNING id', [kind, from, to])).rows[0].id as number;
  try {
    const rows = await readStands(from, to);
    const { notices, untagged } = await storeStands(db, rows, tag);
    await db.query(`UPDATE run SET finished_at=now(), stands_read=$2, notices_touched=$3, untagged=$4, status='ok' WHERE id=$1`, [run, rows.length, notices, untagged]);
    return { stands: rows.length, notices, untagged };
  } catch (e) {
    await db.query(`UPDATE run SET finished_at=now(), status='failed', error=$2 WHERE id=$1`, [run, String(e).slice(0, 500)]);
    throw e;
  }
}

/** The last few days, overlapping on purpose so a missed night is caught up by the next one. */
export function nightly(db: Db, tag: ReturnType<typeof buildTagger>, days = 3, now = new Date()) {
  return loadRange(db, tag, iso(addDays(now, -days)), iso(now), 'nightly');
}

/** Month by month, newest first, skipping months already loaded unless forced. */
export async function backfill(db: Db, tag: ReturnType<typeof buildTagger>, fromMonth: string, toMonth: string, force = false, log: (s: string) => void = console.log) {
  const months: [string, string][] = [];
  for (let [y, m] = toMonth.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` >= fromMonth; m === 1 ? (y--, (m = 12)) : m--) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    months.push([`${y}-${String(m).padStart(2, '0')}-01`, `${y}-${String(m).padStart(2, '0')}-${last}`]);
  }
  for (const [from, to] of months) {
    if (!force) {
      const done = await db.query(`SELECT 1 FROM run WHERE kind='backfill' AND status='ok' AND from_date=$1 AND to_date=$2 LIMIT 1`, [from, to]);
      if (done.rowCount) { log(`${from.slice(0, 7)} already loaded, skipped`); continue; }
    }
    const r = await loadRange(db, tag, from, to, 'backfill');
    log(`${from.slice(0, 7)}: ${r.stands} stands, ${r.notices} notices, ${r.untagged} untagged`);
  }
}
