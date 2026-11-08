// A Postgres on your own computer, for trying the national copy without an account:  npm run localdb
// Data stays in ~/.cumulus-pg (outside the repo) between runs. Leave the window open; Ctrl+C stops it.
// Local only: it listens on localhost and its password is not a secret. Use a managed Postgres for anything shared.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import EmbeddedPostgres from 'embedded-postgres';

const PORT = Number(process.env.LOCALDB_PORT ?? 54330);
const dir = process.env.LOCALDB_DIR ?? path.join(os.homedir(), '.cumulus-pg');
const fresh = !fs.existsSync(path.join(dir, 'PG_VERSION'));
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'cumulus', password: 'cumulus', port: PORT, persistent: true, initdbFlags: ['--lc-messages=C'] });

(async () => {
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase('cumulus');
  const url = `postgres://cumulus:cumulus@localhost:${PORT}/cumulus`;
  console.log(`\nLocal Postgres is running (data in ${dir}).\nIn another window:\n  PowerShell: $env:DATABASE_URL="${url}"\n  bash:       export DATABASE_URL=${url}\nCtrl+C here stops it.`);
  const stop = async () => { await pg.stop(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((e) => { console.error('Local Postgres did not start:', e?.message ?? e); process.exit(1); });
