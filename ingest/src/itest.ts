// Integration test against a throwaway embedded Postgres and the live public GeoServer:  npm run itest
import EmbeddedPostgres from 'embedded-postgres';
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';

import { connect, migrate, saveRegions } from './db';
import { backfill, loadRange, nightly, taggerFromDb } from './pipeline';
import { coverage, findArea, rankNotices, regionSummary } from './queries';
import { fetchRegions } from './regions';
import { SCORE_VERSION, scoreBatch, topNotices } from './score';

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

    // scoring: the three known Reiu notices, with neighbours taken from our own copy
    const ids = ['50000678409', '50000678441', '50000678417'];
    const sc = await scoreBatch(db, { ids });
    check(sc.ok === 3 && sc.failed === 0, `three notices scored (${sc.ok} ok, ${sc.failed} failed)`);
    const rows = (await db.query(`SELECT s.*, n.mkood FROM score s JOIN notice n ON n.id = s.notice_id WHERE s.notice_id = ANY($1)`, [ids])).rows;
    check(rows.every((r) => r.version === SCORE_VERSION && ['high', 'medium', 'low'].includes(r.pressure_tier)), 'each has a pressure tier and the current score version');
    check(rows.every((r) => ['high', 'medium', 'low', 'none'].includes(r.sensitivity) && Array.isArray(r.facts) && Array.isArray(r.gaps)), 'each has sensitivity, facts and gaps');
    check(rows.every((r) => r.detail.nearby_notices_from_db > 0), `neighbouring notices come from the stored copy (${rows.map((r) => r.detail.nearby_notices_from_db).join(', ')})`);
    check(rows.every((r) => r.county_percentile !== null), 'a county percentile is set');
    check(rows.every((r) => r.rank_score !== null && Number(r.rank_score) >= 0), 'a rank score is set');
    const again = await scoreBatch(db, { ids });
    check(again.queued === 0, 'a second run scores nothing that is already current');
    const top = await topNotices(db, { mkood: rows[0].mkood, days: 5000, limit: 5 });
    check(top.length === 3 && Number(top[0].rank) >= Number(top[top.length - 1].rank), 'top returns the scored notices, highest rank first');

    // questions over the stored copy (what the MCP tools use)
    const pa = await findArea(db, 'pärnu'), pb = await findArea(db, 'Pärnu maakond'), nx = await findArea(db, 'Atlantis');
    check(pa.area?.kind === 'county' && pa.area.code === pb.area?.code && !nx.area, 'findArea resolves a county by name, with or without "maakond", and rejects an unknown one');
    const parish = await findArea(db, 'Kuusalu vald');
    check(parish.area?.kind === 'municipality' && /Kuusalu/.test(parish.area.name), 'findArea resolves a municipality');
    const ranked = await rankNotices(db, { area: pa.area, days: 5000, limit: 5 });
    check(ranked.length === 3 && ranked.every((r: any) => r.county === 'Pärnu maakond') && ranked[0].rank >= ranked[2].rank, 'rankNotices returns the scored Pärnu notices, highest first');
    const none = await rankNotices(db, { area: pa.area, days: 5000, onlyMissingCondition: true });
    check(none.every((r: any) => r.missing_condition === true) && none.length <= ranked.length, `only-missing-condition filter returns a subset (${none.length})`);
    const cov = await coverage(db, undefined, 5000);
    check(cov.scored === 3 && cov.unscored > 100, `coverage says how much is not scored yet (${cov.scored} scored, ${cov.unscored} not)`);
    const sum = await regionSummary(db, pa.area, 5000);
    check(sum.totals.notices >= 3 && Object.values(sum.pressure_tiers).reduce((a: number, b: any) => a + b, 0) === 3, 'regionSummary counts notices and only the scored ones in tiers');

    const bundle = process.env.MCP_BUNDLE;
    if (bundle && existsSync(bundle)) {
      const srv = spawn('node', [bundle], { env: { ...process.env, DATABASE_URL: 'postgres://cumulus:cumulus@127.0.0.1:54329/cumulus', PORT: '8791' }, stdio: 'ignore' });
      try {
        for (let i = 0; i < 40; i++) { try { if ((await fetch('http://127.0.0.1:8791/healthz')).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
        const call = async (name: string, args: object) => {
          const r = await fetch('http://127.0.0.1:8791/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
          const t = await r.text(); const line = t.split('\n').find((l) => l.startsWith('data:')) ?? t;
          return JSON.parse(JSON.parse(line.replace(/^data:\s*/, '')).result.content[0].text);
        };
        const rn = await call('rank_notices', { area: 'Pärnu', days: 4000, limit: 5 });
        check(rn.ranked.length === 3 && /not scored yet/.test(rn.coverage.note) && rn.ranked[0].id && rn.ranked[0].map, 'MCP rank_notices answers over HTTP with coverage and links');
        const rs = await call('region_summary', { area: 'Pärnu', days: 4000 });
        check(rs.totals.notices >= 3 && rs.coverage.scored === 3, 'MCP region_summary answers over HTTP');
        const bad = await fetch('http://127.0.0.1:8791/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'rank_notices', arguments: { area: 'Atlantis' } } }) });
        check(/No county or municipality/.test(await bad.text()), 'MCP says plainly when the area is unknown');
      } finally { srv.kill(); }
    } else console.log('SKIP  MCP over HTTP (set MCP_BUNDLE to mcp/dist/server.cjs)');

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
