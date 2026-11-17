# Operations

How the live system runs, how to tell it is healthy, and what to do when it is not. For how the parts fit together see
[`architecture.md`](architecture.md). Setting a part up again from scratch is the last section but one.

## What runs where

| Part | Where | Address | Starts |
| --- | --- | --- | --- |
| Map, `rank-feed.json`, `areas.json`, `feeds/` | Vercel (Hobby), deploys from GitHub | https://eko-guard-live.vercel.app | On every push to `main` |
| Nightly job | GitHub Actions, `.github/workflows/nightly.yml` | Actions tab, workflow `nightly` | Scheduled for 01:41 UTC; by hand with Run workflow |
| Database | Neon Postgres (Free plan), AWS eu-central-1 (Frankfurt) | Neon console | Wakes on the first query, sleeps after 5 idle minutes |
| MCP server | Fly.io app `cumulus-mcp`, one machine, Stockholm | https://cumulus-mcp.fly.dev/mcp | On the first request; stops when idle |
| Tree-cover service | Fly.io app `cumulus-tree`, one machine and a 1 GB volume, Stockholm | https://cumulus-tree.fly.dev | On the first request; stops when idle |

Each Fly app has exactly one machine and no autoscaling, so neither can multiply under load.

## Secrets

The database connection string is the only secret. It lives in four places, and never in the repository or in chat:

| Place | Used by | Set with |
| --- | --- | --- |
| `~/.cumulus-db-url` on the operator's computer, permission 600 | `scripts/deploy.sh`, local commands | Paste from the Neon console: `pbpaste > ~/.cumulus-db-url && chmod 600 ~/.cumulus-db-url` |
| GitHub repository secret `DATABASE_URL` | Nightly job | `gh secret set DATABASE_URL < ~/.cumulus-db-url` |
| Fly secret `DATABASE_URL` on `cumulus-mcp` | MCP database tools | `{ printf 'DATABASE_URL='; cat ~/.cumulus-db-url; } \| fly secrets import --app cumulus-mcp` |
| `.env.local` (git-ignored), written by `neon init` | Local tools only | `neon init` |

Use the **direct** connection string (host without `-pooler`): the copy and the nightly load hold long transactions.

**Rotate it** (after a leak, or when someone leaves): reset the role's password in the Neon console, save the new string to
`~/.cumulus-db-url`, then run the GitHub and Fly commands above. The MCP restarts by itself when its secret changes. Check
with the health checks below.

## Every night

The job loads the notices approved in the last 3 days, scores the unscored ones from the last 7 days, writes the ranked
list and the area report, and commits them to `main` if anything changed; Vercel then redeploys the map. On the 1st of
the month it also refreshes the county, municipality and village boundaries. Commits come from the owner's noreply
address, because Vercel blocks deployments by authors it cannot match to a GitHub account.

- **It starts late.** GitHub queues scheduled runs: in November 2026 the "01:41 UTC" run started around 08:30 UTC. The
  map is still current by mid-morning in Estonia. A fixed time needs another scheduler.
- **How long.** The first full run took 16.5 minutes (556 notices to score). A normal night has about 270 new notices.
  The job times out after 60 minutes.
- **Failure mail.** GitHub emails the account that last changed the schedule when a scheduled run fails.
- **Without the secret** the job stops at "Check secret" with an error and fails, so GitHub sends the failure mail.
  (It used to skip quietly and show green; that hid the missing secret from 10 to 16 Nov 2026.)

## Health checks

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://eko-guard-live.vercel.app/rank-feed.json   # 200
curl -s -o /dev/null -w '%{http_code}\n' https://eko-guard-live.vercel.app/areas.json       # 200
curl -s https://cumulus-mcp.fly.dev/healthz                                                 # ok
curl -s https://cumulus-tree.fly.dev/api/tree/jobs/none                                     # {"state": "none", ...}
gh run list --workflow nightly --limit 3                                                    # latest run: success, several minutes long
cd mcp && npm run smoke -- https://cumulus-mcp.fly.dev/mcp                                  # every line PASS
```

`rank-feed.json` carries a `generatedAt` time and a coverage block. The map's Look first tab says how much of the window is
scored; a low share means the scoring step fell behind.

## When something breaks

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Nightly run failed at "Load the last 3 days" | The public GeoServer was down or slow | Run the workflow again later. Loading overlaps by 3 days, so one missed night fills itself in |
| Nightly run failed at "Score what is new" | A layer timed out for many notices | Failed notices are retried on the next run after an hour. If it repeats, read the log for the layer name |
| Nightly run takes seconds and does nothing | Secret missing or emptied | `gh secret list` should show `DATABASE_URL`. Set it again |
| Database errors mentioning quota, SQLSTATE 53000 or HTTP 402 | Neon Free compute hours (100 a month) or storage (1 GB) used up | Compute resets on the 1st. For storage, see the size check below. Upgrading the Neon plan lifts both |
| Live map has no Look first tab | `rank-feed.json` missing or invalid | Check the health URL; run the workflow by hand |
| Vercel shows "Deployment was blocked" | A commit author GitHub cannot match | Commit with an address linked to a GitHub account |
| Satellite button spins, then errors | Fly machine out of memory, or Sentinel-2 search slow | `fly logs --app cumulus-tree`. Raise `memory` in `fly.toml` to 4 GB if it was killed |
| Claude says the MCP is unreachable | Fly machine starting, or the app is suspended | Wait 10 s and ask again; `fly status --app cumulus-mcp` |
| `fly` says the trial has ended | No card on the Fly account | Add a card at fly.io/trial, then `fly deploy` again |

## Changing the scoring rules

1. Change the rule in `src/services/` (one place; map, MCP and stored scores share it).
2. `npx vitest run`, `cd mcp && npm run smoke`, `cd ingest && npm run calibrate`.
3. Bump `SCORE_VERSION` in `ingest/src/score.ts` (today `v6`).
4. After merging: rescore the last 30 days by hand against the live database (`node ingest/dist/cli.cjs score --since <30 days ago> --limit 9000`,
   about an hour), then run the workflow once so the list uses the new scores.
5. Redeploy the MCP: `fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false`.

## Size and cost

| Item | Now | Limit | When it matters |
| --- | --- | --- | --- |
| Database | 582 MB (929,528 notices, 16 Nov 2026) | 1 GB on Neon Free | About 55 MB a year from new notices plus about 2.4 KB per scored notice: several years of headroom |
| Neon compute | Nightly job plus MCP queries | 100 CU-hours a month | Only under heavy MCP use |
| GitHub Actions | About 5 to 17 minutes a night | 2,000 minutes a month (private repository) | If runs grow past about 60 minutes |
| Fly.io | Two machines that stop when idle | No free tier; bills under $5 a month are waived | If a machine stays up: at most about $6.70 (MCP) and $13.39 (tree cover) a month |
| Vercel | Static site | Hobby plan, non-commercial use | If the project becomes commercial |

Check the database size in the Neon console, or: `psql "$(cat ~/.cumulus-db-url)" -c "select pg_size_pretty(pg_database_size(current_database()))"`.
Costs are from the providers' published prices, not from a bill. Look at the Fly billing page once a week while people
are trying it.

## Access and abuse

- **Fly.io has no spending cap and no billing alerts.** The cost ceiling comes from the setup instead: each app has one
  machine, and Fly only starts and stops existing machines, never adds more. So the worst case is both machines running
  all month (the figures in the table above) plus outbound traffic at about $0.02/GB in Europe. **Never raise the machine
  count** (`fly scale count`) without rechecking this.
- **The MCP has no sign-in.** Anyone with the URL can use it. Its tools only read public data and the stored scores.
  Limits: 60 requests a minute per IP (`RATE_PER_MIN`), 1,500 a day per IP (`RATE_PER_DAY`), 300 a minute in all
  (`GLOBAL_PER_MIN`), and at most 40 requests in flight per machine (`fly.mcp.toml`). Heavy use costs Neon compute hours,
  so share the URL with people you trust.
- **The tree-cover service** runs one job at a time, queues at most 6, allows 6 jobs per visitor an hour and 150 a day in
  all (`MAX_JOBS_PER_DAY`), at most 40 requests in flight (`fly.toml`), and only accepts calls from the map's address
  (`CORS_ORIGIN` in `fly.toml`; change it when the site moves).
- **Kill switch.** If the Fly billing page or the logs (`fly logs --app cumulus-mcp`) show abuse, stop the app
  completely; requests then fail instead of waking it. Undo with `fly scale count 1`.
  ```bash
  fly scale count 0 --app cumulus-mcp --yes
  fly scale count 0 --app cumulus-tree --yes
  ```
  After a surprise bill, write to billing@fly.io: Fly has an accident-forgiveness policy.
- Nothing personal is stored anywhere: no accounts, no email addresses. Watching an area is kept in the reader's browser.

## Setting it up from scratch

The live system has five parts on four services. The sections above cover running it. This one is for setting a part up again from scratch.

| Part | Host | Set up with |
| --- | --- | --- |
| Map and its files | Vercel | Import the repository; `vercel.json` holds the rewrites (Render also works via `render.yaml`) |
| Database, nightly job, first data | Neon, GitHub Actions | `scripts/deploy.sh` (see `../ingest/README.md`, "Putting it online") |
| MCP server | Fly.io `cumulus-mcp` | `../mcp/README.md`, "Deploy" |
| Tree-cover service | Fly.io `cumulus-tree` | Below |

**Front end (Vercel).** The satellite button appears only when `VITE_TREECOVER_API` is set to the tree-cover service's
address in Vercel (Production and Preview); it is set today. Vite writes it into the build, so change it and redeploy:

```bash
vercel env add VITE_TREECOVER_API production
npx vercel --prod
```

Vercel blocks a deployment whose commit author GitHub cannot match to an account ("Deployment was blocked"). Commit with
an address linked to your GitHub account, for example `<id>+<login>@users.noreply.github.com`. The nightly job already does.

**Tree-cover service (Fly.io).** A 2 GB machine that stops when idle and keeps results on a 1 GB volume. Fly has no free
tier, but waives bills under $5 a month; light use stays under it. Fly builds the image remotely, so Docker is not needed
locally. Run these from the repository root:

```bash
fly auth login
fly apps create cumulus-tree --org personal
fly volumes create treecover_data --app cumulus-tree --size 1 --region arn
fly deploy --app cumulus-tree --remote-only --ha=false     # --ha=false: one machine, not two
curl https://cumulus-tree.fly.dev/api/tree/jobs/none         # {"state": "none", ...}
```

A first request after the machine stops takes a few seconds longer. If an analysis is ever killed for lack of memory,
raise `memory` in `fly.toml` to 4 GB. Change `CORS_ORIGIN` in `fly.toml` when the site moves.

## Turning it off

In this order, so nothing keeps failing in the meantime:

```bash
gh workflow disable nightly             # stop the nightly job
fly apps destroy cumulus-mcp            # cannot be undone; a fresh deploy brings it back
fly apps destroy cumulus-tree           # also deletes its volume and cached results
gh secret delete DATABASE_URL
```

Then delete the project in the Neon console and, if wanted, the Vercel project. The map keeps working without the
database (no Look first list, no Areas tab) as long as Vercel serves it.
