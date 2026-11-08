// Does scoring from our stored copy give the same numbers as the live path the map uses?  npm run compare -- <id> [<id> ...]
// Loads the whole neighbourhood of each notice (all dates) into a throwaway Postgres, scores it both ways, prints the difference.
import EmbeddedPostgres from 'embedded-postgres';
import { rmSync } from 'node:fs';

import { centroid } from '@turf/turf';

import { connect, migrate } from './db';
import { readStands, storeStands } from './notices';
import { loadPermit } from '../../src/services/permitLookup';
import { scoreNotice } from './score';
import { fetchRadiusFor } from '../../src/config/accumulatedImpact';

(async () => {
  const ids = process.argv.slice(2);
  if (!ids.length) throw new Error('give at least one notice number');
  const dir = '.pgdata_cmp';
  rmSync(dir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'cumulus', password: 'cumulus', port: 54330, persistent: false, initdbFlags: ['--lc-messages=C'] });
  await pg.initialise(); await pg.start(); await pg.createDatabase('cumulus');
  const db = connect('postgres://cumulus:cumulus@127.0.0.1:54330/cumulus');
  try {
    await migrate(db);
    const rows: Record<string, string | number>[] = [];
    for (const id of ids) {
      const focus = await loadPermit(id);
      if (!focus) { console.log(id, 'not found'); continue; }
      const [lon, lat] = centroid(focus).geometry.coordinates as [number, number];
      const km = fetchRadiusFor(3) + 0.6; // a little wider than the scoring box so edge notices are in
      const dLat = km / 111, dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
      const stands = await readStands('2000-01-01', '2100-01-01', ['valid', 'archive'], [lon - dLon, lat - dLat, lon + dLon, lat + dLat]);
      await storeStands(db, stands, () => null);
      const fromDb = await scoreNotice(db, id, { dry: true });
      const live = await scoreNotice(db, id, { dry: true, live: true });
      rows.push({ id, stands_loaded: stands.length, nearby_db: fromDb.nearby, nearby_live: live.nearby, score_db: +fromDb.score.toFixed(1), score_live: +live.score.toFixed(1),
        pct_db: fromDb.percentile ?? -1, pct_live: live.percentile ?? -1, tier_db: fromDb.tier, tier_live: live.tier, sens_db: fromDb.sensitivity, sens_live: live.sensitivity });
    }
    console.table(rows);
  } finally { await db.end(); await pg.stop(); rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
