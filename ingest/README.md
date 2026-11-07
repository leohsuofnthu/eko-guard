# Cumulus ingest: the national pipeline

Copies every Estonian forest felling notice into Postgres, tags each with its settlement, municipality
and county, and keeps the copy current. Questions and scoring then read the copy, not the public map
server: about 8,000 notices were approved nationwide in the 30 days to 7 Nov 2026 (about 270 a day),
too many to assess live.

Public data only (Metsaregister and EHAK boundaries through the public GeoServer). Plain Postgres, no
extensions, so any managed host works (Supabase, Neon, Fly Postgres).

```
cd ingest && npm install && npm run build
export DATABASE_URL=postgres://user:pass@host:5432/dbname
node dist/cli.cjs migrate                        # create tables (safe to repeat)
node dist/cli.cjs regions                        # boundaries, about 12 s; refresh monthly
node dist/cli.cjs backfill --from 2018-01        # history, month by month, newest first, resumable
node dist/cli.cjs nightly                        # the last 3 days, overlapping on purpose
node dist/cli.cjs status                         # notices per county, last runs
```

Tables: `county`, `municipality`, `settlement` (boundaries), `stand` (one row per stand on a notice),
`notice` (one row per notice, rebuilt from its stands), `run` (every load, so a failed night is visible).

Tests: `npm run itest` starts a throwaway Postgres (embedded, no Docker) and loads real notices from the
public server. It checks the 15 counties, that the known Reiu notices are loaded and tagged Pärnu county,
that loading a day twice changes nothing, that a month is not backfilled twice, and that nightly works.
Postgres will not start as root: on a root-only machine run it as a normal user.

Known limits: nightly sees notices by approval date, so a notice changed or annulled later is not noticed
yet (the archive layer's `arhiveerimise_aeg` can be used for that). Decision text (`reason`) is filled later,
for notices that get scored. Stand shapes are not stored; shares of nesting colour and the like are computed
from live layers around a notice when it is scored.

## Nightly schedule (GitHub Actions)

`nightly-ingest.workflow.yml` runs the nightly load at 01:41 UTC. It must live in `.github/workflows/`,
which tools like Claude cannot write to, so move it yourself once:

```
mkdir -p .github/workflows && git mv ingest/nightly-ingest.workflow.yml .github/workflows/nightly-ingest.yml
```

Then add the repository secret `DATABASE_URL`. Until it is set the workflow skips quietly. Scheduled runs
only start from the default branch. Run `regions` and `backfill` by hand once before the first nightly.
