import { connect, migrate, saveRegions } from './db';
import { backfill, iso, loadRange, nightly, taggerFromDb } from './pipeline';
import { fetchRegions } from './regions';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name: string) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
const has = (name: string) => rest.includes(`--${name}`);
const HELP = `Cumulus ingest. Set DATABASE_URL first.
  migrate                           create tables
  regions                           load county, municipality, settlement boundaries (monthly)
  load --from D --to D              load notices approved in a date range (YYYY-MM-DD)
  nightly [--days 3]                load the last days; run this every night
  backfill --from YYYY-MM [--to YYYY-MM] [--force]   load history month by month, newest first
  status                            counts per county and the last runs`;

(async () => {
  if (!cmd || cmd === 'help') return console.log(HELP);
  const db = connect();
  try {
    if (cmd === 'migrate') { await migrate(db); console.log('schema ready'); }
    else if (cmd === 'regions') {
      await migrate(db);
      const r = await fetchRegions();
      await saveRegions(db, r);
      console.log(`regions saved: ${r.counties.length} counties, ${r.municipalities.length} municipalities, ${r.settlements.length} settlements (export ${r.exported})`);
    } else if (cmd === 'load') {
      const from = opt('from'), to = opt('to');
      if (!from || !to) throw new Error('load needs --from and --to (YYYY-MM-DD)');
      console.log(await loadRange(db, await taggerFromDb(db), from, to));
    } else if (cmd === 'nightly') {
      console.log(await nightly(db, await taggerFromDb(db), Number(opt('days') ?? 3)));
    } else if (cmd === 'backfill') {
      const from = opt('from');
      if (!from) throw new Error('backfill needs --from YYYY-MM');
      await backfill(db, await taggerFromDb(db), from, opt('to') ?? iso(new Date()).slice(0, 7), has('force'));
    } else if (cmd === 'status') {
      const by = await db.query(`SELECT coalesce(c.name,'(untagged)') AS county, count(*)::int AS notices, round(sum(n.area_ha))::int AS ha, max(n.approved) AS latest
                                 FROM notice n LEFT JOIN county c USING (mkood) GROUP BY 1 ORDER BY 2 DESC`);
      console.table(by.rows);
      const runs = await db.query(`SELECT id, kind, from_date::text, to_date::text, status, stands_read, notices_touched, untagged, to_char(finished_at,'YYYY-MM-DD HH24:MI') AS finished FROM run ORDER BY id DESC LIMIT 8`);
      console.table(runs.rows);
    } else { console.log(HELP); process.exitCode = 1; }
  } finally { await db.end(); }
})().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
