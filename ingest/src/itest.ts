// Integration test against a throwaway embedded Postgres and the live public GeoServer:  npm run itest
import EmbeddedPostgres from 'embedded-postgres';
import { rmSync } from 'node:fs';

import { connect, migrate, saveRegions } from './db';
import { backfill, loadRange, nightly, taggerFromDb } from './pipeline';
import { fetchRegions } from './regions';

let failed = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };

(async () => {
  const dir = '.pgdata';
  rmSync(dir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'cumulus', password: 'cumulus', port: 54329, persistent: false, initdbFlags: ['--lc-messages=C'] });
  await pg.initialise(); await pg.start(); await pg.createDatabase('cumulus');
  const db = connect('postgres://cumulus:cumulus@127.0.0.1:54329/cumulus');
  try {
    await migrate(db); await migrate(db);
    check(true, 'schema created twice without error');
    await saveRegions(db, await fetchRegions());
    const n = async (sql: string, p: unknown[] = []) => Number((await db.query(sql, p)).rows[0].n);
    check((await n('SELECT count(*) AS n FROM county')) === 15, '15 counties loaded');
    check((await n('SELECT count(*) AS n FROM settlement')) > 4000, 'settlements loaded');

    const tag = await taggerFromDb(db);
    const first = await loadRange(db, tag, '2024-01-04', '2024-01-04');
    check(first.notices > 100, `a day of notices loaded (${first.notices} notices, ${first.stands} stands)`);
    const reiu = await db.query(`SELECT n.id, c.name AS county FROM notice n LEFT JOIN county c USING (mkood) WHERE n.id = ANY($1)`, [['50000678409', '50000678441', '50000678417']]);
    check(reiu.rowCount === 3, 'the three known Reiu notices are in the table');
    check(reiu.rows.every((r) => r.county === 'Pärnu maakond'), 'and are tagged Pärnu county');
    check(first.untagged <= first.notices * 0.01, `at most 1% untagged (${first.untagged})`);

    const before = await n('SELECT count(*) AS n FROM notice');
    const stands = await n('SELECT count(*) AS n FROM stand');
    await loadRange(db, tag, '2024-01-04', '2024-01-04');
    check((await n('SELECT count(*) AS n FROM notice')) === before && (await n('SELECT count(*) AS n FROM stand')) === stands, 'loading the same day again changes nothing');
    check((await n(`SELECT count(*) AS n FROM notice WHERE area_ha IS NULL OR types IS NULL`)) === 0, 'every notice has area and felling type');

    const logs: string[] = [];
    await backfill(db, tag, '2024-02', '2024-02', false, (s) => logs.push(s));
    await backfill(db, tag, '2024-02', '2024-02', false, (s) => logs.push(s));
    check(logs.length === 2 && /already loaded/.test(logs[1]), 'backfill skips a month it has already loaded');
    const nt = await nightly(db, tag, 3);
    check(nt.stands > 0, `nightly loads the last 3 days (${nt.notices} notices)`);
    check((await n(`SELECT count(*) AS n FROM run WHERE status='ok'`)) >= 4, 'every load is logged in run');
  } finally { await db.end(); await pg.stop(); rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
