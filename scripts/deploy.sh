#!/usr/bin/env bash
# Puts the nightly pipeline online in one go. Run it yourself, from anywhere inside the repo.
#
#   1. Create a managed Postgres and save its connection string in ~/.cumulus-db-url   (then: chmod 600 ~/.cumulus-db-url)
#   2. Start the local database that holds the data to move:   cd ingest && npm run localdb
#   3. ./scripts/deploy.sh --check    looks only and changes nothing
#      ./scripts/deploy.sh            asks you to type "yes" before every step that changes something outside this computer
#
# The steps: copy the local database to the managed one, set the GitHub secret DATABASE_URL, run the nightly workflow once
# and wait until the ranked list is on the live site. The MCP server on Fly is not part of this.
# The connection string is never printed (only its host) and never put on a command line.
#
# Settings, all optional:  CUMULUS_DB_URL_FILE (default ~/.cumulus-db-url)   SOURCE_DATABASE_URL (default: the local database
# from `npm run localdb`)   CUMULUS_SITE (default https://eko-guard-live.vercel.app)
set -euo pipefail

URL_FILE="${CUMULUS_DB_URL_FILE:-$HOME/.cumulus-db-url}"
SRC_URL="${SOURCE_DATABASE_URL:-postgres://cumulus:cumulus@localhost:54330/cumulus}"
SITE="${CUMULUS_SITE:-https://eko-guard-live.vercel.app}"
CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1

say() { printf '%s\n' "$*"; }
fail() { printf 'STOP: %s\n' "$*" >&2; exit 1; }

# A step that changes something outside this computer only goes on after you type yes.
ask() {
  [ -t 0 ] || fail "run this in a terminal: it asks before it changes anything"
  local a
  read -r -p "$1 Type yes to go on: " a
  [ "$a" = "yes" ]
}

# Reads a connection string on stdin and prints only its host.
host_of() {
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(new URL(s.trim()).host)}catch{console.log("(not a valid URL)")}})'
}

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

# Notices in the database named by DATABASE_URL: a number, or "unreachable: reason" with any password removed.
count_notices() {
  (cd "$ROOT/ingest" && node -e '
    const { Client } = require("pg");
    (async () => {
      const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000 });
      try {
        await c.connect();
        try { console.log((await c.query("select count(*)::int n from notice")).rows[0].n); } catch { console.log("0"); }
      } catch (e) {
        console.log("unreachable: " + String(e.message).split("\n")[0].replace(/\/\/[^@\/]*@/g, "//***@"));
      } finally { await c.end().catch(() => {}); }
    })();')
}

say "== checks =="
for t in node npm git gh curl; do command -v "$t" >/dev/null || fail "$t is not installed"; done
gh auth status >/dev/null 2>&1 || fail "gh is not logged in. Run: gh auth login"
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
say "repository: $REPO"

[ -f "$URL_FILE" ] || fail "no connection string at $URL_FILE. Save the managed database's connection string there, then run: chmod 600 $URL_FILE"
PERMS="$(stat -f '%Lp' "$URL_FILE" 2>/dev/null || stat -c '%a' "$URL_FILE")"
{ [ "$PERMS" = "600" ] || [ "$PERMS" = "400" ]; } || fail "$URL_FILE has permission $PERMS, so others may read it. Run: chmod 600 $URL_FILE"
DST_URL="$(<"$URL_FILE")"
DST_URL="${DST_URL//[$'\r\n']/}"
[ -n "$DST_URL" ] || fail "$URL_FILE is empty"
case "$DST_URL" in postgres://* | postgresql://*) ;; *) fail "$URL_FILE does not hold a postgres:// connection string" ;; esac
[ "$DST_URL" != "$SRC_URL" ] || fail "the managed database and the local one are the same database"
say "managed database host: $(printf '%s' "$DST_URL" | host_of)"
say "local database host:   $(printf '%s' "$SRC_URL" | host_of)"

if [ ! -f ingest/dist/cli.cjs ]; then
  say "building ingest (first time)..."
  npm ci --ignore-scripts >/dev/null
  (cd ingest && npm ci --ignore-scripts >/dev/null && npm run build >/dev/null)
fi

SRC_N="$(DATABASE_URL="$SRC_URL" count_notices)"
DST_N="$(DATABASE_URL="$DST_URL" count_notices)"
say "notices in the local database:   $SRC_N"
say "notices in the managed database: $DST_N"
case "$SRC_N" in unreachable* | 0) fail "the local database is not running or is empty. Start it: cd ingest && npm run localdb" ;; esac
case "$DST_N" in unreachable*) fail "cannot reach the managed database: $DST_N" ;; esac

HAS_SECRET=0
gh secret list | grep -q '^DATABASE_URL' && HAS_SECRET=1
say "GitHub secret DATABASE_URL:   $([ "$HAS_SECRET" = 1 ] && echo set || echo 'not set')"
say "workflow nightly:             $(gh workflow list | awk '$1=="nightly"{print $2}' | head -1)"
say "ranked list on the live site: HTTP $(curl -s -o /dev/null -w '%{http_code}' "$SITE/rank-feed.json")"
if [ "$CHECK_ONLY" = 1 ]; then
  say "check finished: nothing was changed."
  exit 0
fi

say
say "== step 1: copy the local database to the managed one =="
if [ "$DST_N" -ge "$SRC_N" ]; then
  say "the managed database already has $DST_N notices: skipping the copy"
else
  ask "Copy $SRC_N notices to $(printf '%s' "$DST_URL" | host_of)? It deletes nothing and can be run again." || fail "stopped before the copy"
  SOURCE_DATABASE_URL="$SRC_URL" DATABASE_URL="$DST_URL" node ingest/dist/cli.cjs copy
fi

say
say "== step 2: the GitHub secret =="
if [ "$HAS_SECRET" = 1 ]; then
  say "DATABASE_URL is already set on $REPO: leaving it. To replace it: gh secret set DATABASE_URL < $URL_FILE"
else
  ask "Set the secret DATABASE_URL on $REPO from $URL_FILE?" || fail "stopped before the secret"
  gh secret set DATABASE_URL < "$URL_FILE"
fi

say
say "== step 3: run the nightly workflow once =="
say "It loads the last 3 days, scores what is new, writes public/rank-feed.json and COMMITS it to main, which makes Vercel deploy the map."
ask "Run it now?" || fail "stopped before the run"
BEFORE="$(gh run list --workflow nightly --limit 1 --json databaseId -q '.[0].databaseId // 0')"
gh workflow run nightly
ID="$BEFORE"
for _ in $(seq 1 24); do
  sleep 5
  ID="$(gh run list --workflow nightly --limit 1 --json databaseId -q '.[0].databaseId // 0')"
  [ "$ID" != "$BEFORE" ] && break
done
[ "$ID" != "$BEFORE" ] || fail "the run did not start within 2 minutes. Look at the Actions tab of $REPO"
gh run watch "$ID" --exit-status || fail "the workflow failed. See: gh run view $ID --log-failed"

say
say "== step 4: wait for the live site =="
CODE=000
for _ in $(seq 1 36); do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "$SITE/rank-feed.json")"
  [ "$CODE" = 200 ] && break
  sleep 10
done
if [ "$CODE" = 200 ]; then
  say "done: $SITE/rank-feed.json is live. Open the map: the Look first tab and the pins are there."
else
  say "the workflow succeeded, but the list is not on the live site yet (HTTP $CODE). Vercel may still be building: check again in a few minutes."
fi
