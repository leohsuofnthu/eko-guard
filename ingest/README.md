# Cumulus ingest: the national pipeline

**In one line:** copy every notice into Postgres, score them, and let Claude (through `../mcp`) ask "which notices in this county deserve a look first?".

**Live:** a Neon Postgres in Frankfurt holds every notice since 2016-11-09 (930,084 on 16 Nov 2026, 582 MB), and the GitHub Actions job `nightly` keeps it current and publishes the list and the area report. Running it: `../docs/operations.md`.

Steps to build one from scratch, in order: **1** create a Postgres database, **2** `migrate`, **3** `regions`, **4** `backfill`, **5** `score`, **6** give the MCP the `DATABASE_URL`, **7** run `nightly` every night. Commands are below.

Copies every Estonian forest felling notice into Postgres, tags each with its settlement, municipality
and county, and keeps the copy current. Questions and scoring then read the copy, not the public map
server: about 8,000 notices were approved nationwide in the 30 days to 7 Nov 2026 (about 270 a day),
too many to assess live.

Public data only (Metsaregister and EHAK boundaries through the public GeoServer). Plain Postgres, no
extensions, so any managed host works. The live one is Neon (Free plan: 1 GB storage, 100 compute hours a month).

**No database yet?** `npm run localdb` (in `ingest/`, after `npm ci`) starts a Postgres on your own computer, with
the data kept in `~/.cumulus-pg`. Leave that window open and set `DATABASE_URL` to the address it prints. It is for
trying things locally; use a managed Postgres for anything other people use. The full history from 2016 is about
0.6 GB (measured: 530 MB for the nine years from 2017-11, about 55 MB more a year; a stored score adds about 2.4 KB, so score a recent window rather than all of it) and takes a few hours to load (several `backfill --from A --to B` runs over different years can go side by
side; loading a month twice changes nothing).

```
cd ingest && npm ci && npm run build      # run `npm ci` in the repo root first: scoring reuses the map's code
export DATABASE_URL=postgres://user:pass@host:5432/dbname
node dist/cli.cjs migrate                        # create tables (safe to repeat)
node dist/cli.cjs regions                        # boundaries, about 12 s; refresh monthly
node dist/cli.cjs backfill --from 2018-01        # history, month by month, newest first, resumable
node dist/cli.cjs nightly                        # the last 3 days, overlapping on purpose
node dist/cli.cjs status                         # notices per county, last runs
node dist/cli.cjs score --county 0068 --limit 200  # score notices that have no current score (newest first)
node dist/cli.cjs score --county 0068 --since 2026-10-01 --live   # before the history is loaded: neighbours from the public server
node dist/cli.cjs top --county 0068 --days 7       # the triage list: highest rank first
node dist/cli.cjs digest --county 0068 --days 30 > pärnu.md   # the same list in plain words, with map links, to share
node dist/cli.cjs feed                             # the ranked list the map reads (public/rank-feed.json)
SOURCE_DATABASE_URL=postgres://...local... node dist/cli.cjs copy   # DATABASE_URL is filled from SOURCE_DATABASE_URL
```

**Putting it online.** The register's data starts in November 2016, so "the full history" is that, not 2016-01 (the earlier
months come back with 0 notices). Loaded, it is about 0.6 GB (930,000 notices, 581 MB measured on 9 Nov 2026).

1. Create a managed Postgres and keep its connection string out of the chat and out of the repo (a local file with permission 600 is enough).
2. Fill it. Either run `migrate`, `regions` and `backfill --from 2016-11` against it (hours, and it asks the public server again), or copy the
   database you already have with `copy` (about 40 seconds on one computer; over a network it depends on the link). `copy` creates the tables, skips rows that
   are already there, counts both sides at the end and fails if the target has fewer rows. It deletes nothing. Run it again if it stops.
3. Add the connection string as the repository secret `DATABASE_URL`. `.github/workflows/nightly.yml` then runs every night: load the last 3 days,
   score what is new, write `public/rank-feed.json` and commit it, which makes Vercel deploy the map with the new list. Without the secret the run does nothing.
4. Run it once by hand (Actions, "nightly", Run workflow) and look at the log. Scheduled runs only start from the default branch, and GitHub starts them hours late.

**The quick way.** Steps 2 to 4 are in `scripts/deploy.sh`. Save the managed database's connection string in `~/.cumulus-db-url` (`chmod 600`), start
the local database (`npm run localdb`), then run `./scripts/deploy.sh --check` (looks only, changes nothing) and, when it reads right, `./scripts/deploy.sh`.
It asks you to type `yes` before it copies the data, before it sets the secret `DATABASE_URL`, and before it runs the workflow (which commits the ranked
list to main), and then waits for `rank-feed.json` to appear on the live site. It never prints the connection string, only the host. The MCP server on Fly is
not part of it. It was run end to end on 16 Nov 2026: the copy of 930,000 notices to Neon took about 10 minutes, the first workflow run 16.5 minutes.

Scoring cost: about 0.5 s a notice from the stored copy (about 1 s with `--live`), so a night's 270 notices take two or three minutes. A change
to the scoring rules means scoring the window again by hand against the live database, for example `score --since <30 days ago>` (about 65 minutes for 7,700 notices); score
the last 30 days only, not the whole history (a stored score is about 2.4 KB, so all of it would be about 2 GB).

**The weekly list.** `digest` is what to hand to a person: the top notices (default 10) that can still be challenged, each
with its place, size, days left and the reasons in plain sentences, plus a map link. It states how many notices in the window are not scored yet
(they cannot appear), and repeats that the order is a work list and not a finding. Only stored facts become sentences; run `score` first.

**The list on the map.** `node dist/cli.cjs feed` writes `../public/rank-feed.json`: the top 400 scored notices that can still be challenged
(`--days`, `--limit`, `--out` change that), with the reasons, small labels and the coverage (how many notices of the window are scored). The map is a static
site and cannot reach the database, so this file is the hand-over; it shows as the "Look first" tab next to the habitat list. The file is git-ignored for
local work; the nightly job writes it and commits it with `git add -f`. Without it the map shows the habitat list alone.

**Areas and watching.** `node dist/cli.cjs areas` writes `../public/areas.json` and `../public/feeds/`. For every compensation area, protected area,
conservation zone, Natura 2000 site and bird area of 10 ha or more it says how much lies under notices since 2018, the last 12 months against the 12 before,
the notices of the last 90 days, hectares per year, and the notices of the last 60 days. It needs no scores, only the loaded notices, and takes about
25 seconds (930,000 notices against 1,389 areas; 646 are listed, the rest have no notice). The nightly job writes and commits both. Areas with the same outline (a park that is also a Natura site
and a bird area) are listed once. A notice counts when its centre lies inside and counts whole, so shares are upper-end figures; the stored copy counts
one entry per notice, so it reads a little lower than the live figure (Reiu compensation area: 24% here, about 27% live).

The map shows it as the "Areas" tab: find an area, sort by busiest now, most covered or rising fastest, open it for its newest notices, and star it to
watch it. Watching is kept in the reader's own browser: when they come back, notices approved since their last look are marked. To be told without
opening the map, each area has an Atom feed (`feeds/area-<code>.xml`) and each county one for notices inside any designated area
(`feeds/county-<code>.xml`): add it to a feed reader or to a feed-to-email service. No address is stored by us, so there is nothing to sign up for and
nothing to leak. Feed dates come from the notices, so a file only changes when its notices do.

`score` runs the same assessment as the map and the MCP (`src/services/screenNotice.ts`), but reads the neighbouring notices from our
copy instead of the public server (one fetch fewer, about 1 s saved per notice). Other pressure sources and the
ecological context are still fetched live. With `--live` it reads the neighbouring notices from the public server instead, as the map does: correct before the
history is loaded, about 1 s slower per notice, and stored as `v5-live` so the next normal `score` run redoes it from
our copy. Each result is stored with its version (`v5`), facts, gaps,
a percentile among the notices of its own county, and a triage rank (the same formula as the map's look-first rank card, `src/services/triageRank.ts`). The rank orders a work list; it is not
a measure of risk. Failed notices are retried after an hour.

Check the rank against known cases: `npm run calibrate` scores the contested notices in `cases/contested.json`
and a seeded random sample, and prints where the known cases fall (`--controls N`, `--cases file`). Forty known notices from five disputes (sixteen from one forest, nineteen unconfirmed) is still too few to tune on; the aim is about 30, each with a source.

Check against the live path: `npm run compare -- <notice> [<notice> ...]` loads a notice's whole
neighbourhood into a throwaway Postgres and scores it both ways. On three notices tiers and sensitivity
were identical and scores differed by at most 1 point (percentile by at most 3); the stored copy sees about
10-30% fewer neighbours because it counts one entry per notice and only notices with a stand in the box.

Tables: `county`, `municipality`, `settlement` (boundaries), `stand` (one row per stand on a notice),
`notice` (one row per notice, rebuilt from its stands), `score` (latest result per notice), `run` (every load, so a failed night is visible).

Tests: `npm run itest` starts a throwaway Postgres (embedded, no Docker) and loads real notices from the
public server. It checks the 15 counties, that the known Reiu notices are loaded and tagged Pärnu county,
that loading a day twice changes nothing, that a month is not backfilled twice, and that nightly works.
Postgres will not start as root: on a root-only machine run it as a normal user.

Known limits: nightly sees notices by approval date, so a notice changed or annulled later is not noticed
yet (the archive layer's `arhiveerimise_aeg` can be used for that). Decision text (`reason`) is filled later,
for notices that get scored. Stand shapes are not stored; shares of nesting colour and the like are computed
from live layers around a notice when it is scored.
