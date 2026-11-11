import { connect, migrate, saveRegions } from './db';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { buildAreas } from './areas';
import { copyAll, hostOf } from './copy';
import { digest } from './digest';
import { buildFeed } from './feed';
import { backfill, iso, loadRange, nightly, taggerFromDb } from './pipeline';
import { fetchRegions } from './regions';
import { scoreBatch, topNotices } from './score';

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name: string) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
const has = (name: string) => rest.includes(`--${name}`);
const HELP = `Cumulus ingest. Set DATABASE_URL first.
  migrate                           create tables
  regions                           load county, municipality, settlement boundaries (monthly)
  load --from D --to D              load notices approved in a date range (YYYY-MM-DD)
  nightly [--days 3]                load the last days; run this every night
  backfill --from YYYY-MM [--to YYYY-MM] [--force]   load history month by month, newest first
  score [--limit N] [--since D] [--county 0068] [--ids a,b] [--live]   score notices that have no current score;
                                    --live reads neighbouring notices from the public server (before the history is loaded)
  top [--county 0068] [--days 7] [--limit 10]                 the short list: what to look at first
  digest [--county 0068] [--days 30] [--limit 10]             the same list as plain-words Markdown with map links
                                    (only notices that can still be challenged; redirect to a file to share it)
  feed [--days 30] [--limit 400] [--out ../public/rank-feed.json]   write the ranked list the map reads (JSON, public data only)
  areas [--out ../public]          write the area report (areas.json) and the feeds people subscribe to (feeds/*.xml)
  copy                             move the whole copy to another Postgres: SOURCE_DATABASE_URL is read, DATABASE_URL is filled
                                    (creates the tables, skips rows already there, counts both sides, deletes nothing)
  status                           counts per county and the last runs`;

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
    } else if (cmd === 'score') {
      const r = await scoreBatch(db, { limit: Number(opt('limit') ?? 300), since: opt('since'), mkood: opt('county'), ids: opt('ids')?.split(','), live: has('live'), log: console.log });
      console.log(r);
    } else if (cmd === 'top') {
      console.table(await topNotices(db, { mkood: opt('county'), days: Number(opt('days') ?? 7), limit: Number(opt('limit') ?? 10) }));
    } else if (cmd === 'digest') {
      console.log(await digest(db, { mkood: opt('county'), days: Number(opt('days') ?? 30), limit: Number(opt('limit') ?? 10) }));
    } else if (cmd === 'feed') {
      const out = path.resolve(opt('out') ?? '../public/rank-feed.json');
      const feed = await buildFeed(db, { days: Number(opt('days') ?? 30), limit: Number(opt('limit') ?? 400) });
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, JSON.stringify(feed));
      console.log(`feed written: ${feed.items.length} notices, ${feed.coverage.scored} of ${feed.coverage.notices} in the window scored (${out})`);
    } else if (cmd === 'areas') {
      const out = path.resolve(opt('out') ?? '../public');
      const r = await buildAreas(db, out);
      console.log(`areas written: ${r.listed} of ${r.measured} measured areas have notices since 2018, ${r.feeds} feeds (${r.file})`);
    } else if (cmd === 'copy') {
      const from = process.env.SOURCE_DATABASE_URL;
      const to = process.env.DATABASE_URL;
      if (!from) throw new Error('copy needs SOURCE_DATABASE_URL, the database to read from. DATABASE_URL is the one to fill.');
      if (from === to) throw new Error('SOURCE_DATABASE_URL and DATABASE_URL are the same database.');
      const source = connect(from);
      try {
        console.log(`copy from ${hostOf(from)} to ${hostOf(to ?? '')}`);
        const res = await copyAll(source, db);
        console.table(res);
        const short = res.filter((r) => r.target < r.source);
        if (short.length) throw new Error(`target has fewer rows than the source in: ${short.map((r) => r.table).join(', ')}; run copy again`);
        console.log('copy finished: every table has at least as many rows on the target as on the source');
      } finally {
        await source.end();
      }
    } else if (cmd === 'status') {
      const by = await db.query(`SELECT coalesce(c.name,'(untagged)') AS county, count(*)::int AS notices, round(sum(n.area_ha))::int AS ha, max(n.approved) AS latest
                                 FROM notice n LEFT JOIN county c USING (mkood) GROUP BY 1 ORDER BY 2 DESC`);
      console.table(by.rows);
      const runs = await db.query(`SELECT id, kind, from_date::text, to_date::text, status, stands_read, notices_touched, untagged, to_char(finished_at,'YYYY-MM-DD HH24:MI') AS finished FROM run ORDER BY id DESC LIMIT 8`);
      console.table(runs.rows);
    } else { console.log(HELP); process.exitCode = 1; }
  } finally { await db.end(); }
})().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
