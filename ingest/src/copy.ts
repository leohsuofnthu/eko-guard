// Moves the national copy from one Postgres to another, for example from the local one to a managed host:
//   SOURCE_DATABASE_URL=postgres://...local... DATABASE_URL=postgres://...managed... node dist/cli.cjs copy
// It creates the tables on the target, copies every row in batches and counts both sides at the end. It never deletes
// anything, and running it again is safe: rows that are already there are skipped.
import type { Db } from './db';
import { migrate } from './db';

/** Parents before children (score refers to notice, municipality to county), with the key each table is read in. */
const TABLES: { name: string; key: string[] }[] = [
  { name: 'county', key: ['mkood'] },
  { name: 'municipality', key: ['okood'] },
  { name: 'settlement', key: ['akood'] },
  { name: 'meta', key: ['key'] },
  { name: 'notice', key: ['id'] },
  { name: 'stand', key: ['notice_id', 'katastri_nr', 'eraldise_nr'] },
  { name: 'score', key: ['notice_id'] },
  { name: 'run', key: ['id'] },
];

/** Rows per read and per insert. 1,000 rows of the widest table is about 19,000 parameters, under Postgres' 65,535. */
const BATCH = 1000;

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

/** Only the host, never the user or password, so a log line is safe to share. */
export const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown host';
  }
};

async function columnsOf(db: Db, table: string): Promise<string[]> {
  const r = await db.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [table],
  );
  return r.rows.map((x) => x.column_name as string);
}

/**
 * Every column is read as text and written back as text: Postgres turns it into the column's own type on insert. That keeps
 * dates, timestamps, numbers and JSON exactly as they were, with no JavaScript date or float in between.
 */
async function copyTable(source: Db, target: Db, name: string, key: string[], log: (s: string) => void): Promise<number> {
  const cols = await columnsOf(source, name);
  // Columns are always written as t."col": a bare "col" in ORDER BY would bind to the output column of the same name,
  // which is the ::text version, and an integer key such as stand.eraldise_nr would then sort as text (10 before 2)
  // while the WHERE below compares it as a number. Batches would repeat some rows and skip others.
  const select = cols.map((c) => `t.${q(c)}::text`).join(', ');
  const keyIdx = key.map((k) => cols.indexOf(k));
  const keyCols = key.map((k) => `t.${q(k)}`).join(', ');
  let last: (string | null)[] | null = null;
  let copied = 0;

  for (;;) {
    const where = last ? `WHERE (${keyCols}) > (${key.map((_, i) => `$${i + 1}`).join(', ')})` : '';
    const read = await source.query({ text: `SELECT ${select} FROM ${q(name)} t ${where} ORDER BY ${keyCols} LIMIT ${BATCH}`, values: last ?? [], rowMode: 'array' });
    const rows = read.rows as (string | null)[][];
    if (rows.length === 0) break;

    const values: (string | null)[] = [];
    const tuples = rows.map((row, r) => {
      values.push(...row);
      return `(${cols.map((_, c) => `$${r * cols.length + c + 1}`).join(', ')})`;
    });
    await target.query(`INSERT INTO ${q(name)} (${cols.map(q).join(', ')}) VALUES ${tuples.join(', ')} ON CONFLICT DO NOTHING`, values);

    copied += rows.length;
    last = keyIdx.map((i) => rows[rows.length - 1][i]);
    if (copied % 50_000 < BATCH) log(`  ${name}: ${copied.toLocaleString()} rows`);
  }
  return copied;
}

async function count(db: Db, name: string): Promise<number> {
  return Number((await db.query(`SELECT count(*)::bigint AS n FROM ${q(name)}`)).rows[0].n);
}

export interface CopyResult { table: string; source: number; target: number }

export async function copyAll(source: Db, target: Db, log: (s: string) => void = console.log): Promise<CopyResult[]> {
  await migrate(target);
  for (const t of TABLES) {
    log(`${t.name}...`);
    await copyTable(source, target, t.name, t.key, log);
  }
  // The run log has a serial id: move the counter past the copied ids so the next run does not reuse one.
  await target.query(`SELECT setval(pg_get_serial_sequence('run', 'id'), greatest((SELECT coalesce(max(id), 0) FROM run), 1))`);

  const out: CopyResult[] = [];
  for (const t of TABLES) out.push({ table: t.name, source: await count(source, t.name), target: await count(target, t.name) });
  return out;
}
