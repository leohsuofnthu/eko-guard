# Cumulus MCP server

Lets Claude ask questions about Estonian forest felling notices, using the same scoring code as the map.
Public data only. A screening aid, not a legal finding.

**Find with the MCP, look with the map.** Ask Claude which notices deserve a look. Every notice it returns has an
`open_in_platform` link that opens that notice on the Cumulus map, with the evidence and the layers.

## Try it on your own computer (free, 5 minutes)

You need Node 20 or newer. Run these from the **repository root**, then from `mcp/`. The server bundles the map's
scoring code, so the root install is required.

```powershell
npm ci                       # repo root: the map's packages
cd mcp
npm ci
npm run build
$env:PORT=8787; npm start    # leave this window open. Linux/macOS: PORT=8787 npm start
```

Check it in a second window (`cd mcp`, then `npm run smoke`). It needs internet, because it asks the public map server.
All checks should say `PASS`.

Connect it to Claude Code, once:

```powershell
claude mcp add --transport http cumulus http://localhost:8787/mcp
```

Then run `claude` and ask, for example:
- "Which clear-fellings were approved in the Reiu compensation area in January 2024?"
- "Scan the Luitemaa nature reserve for notices from the last 60 days. Which should I look at first?"
- "Assess permit 50000678441: why does it rank where it does? Give me the map link."
- "What does the screen not see?" (it reads the blind-spots resource)

A tested demo script is in `../docs/demo.md`.

claude.ai on the web cannot reach `localhost`. To use it there, give the server a public address (see Deploy).

## Tools

| Tool | What it does | Needs the database? |
| --- | --- | --- |
| `get_permit` | One notice by number: facts, map link | No |
| `assess_permit` | Full evidence for a notice: tiers, the look-first rank with its reasons, facts, gaps (about 2-4 s, instant when repeated) | No |
| `permits_near` | Notices around a point | No |
| `geocode_place` | Village or parish name to coordinates (OpenStreetMap) | No |
| `find_protected_area` | Compensation, protected, bird, Natura 2000 areas and peatlands by name (EELIS); OpenStreetMap does not know most of them | No |
| `search_notices_by_criteria` | Notices by designated area (`area_name`, inside its boundary), place or point, plus date, type, size | No |
| `scan_recent_notices` | New notices in an area; the top few get the full assessment and are listed by look-first rank (about 3-20 s) | No |
| `rank_notices` | A county's or municipality's work list, highest rank first | **Yes** |
| `region_summary` | Counts and concentration for a county or municipality | **Yes** |

Resource: `forestry://meta/blind-spots`. Claude reads it before drawing conclusions.

The two database tools only appear when `DATABASE_URL` is set. They read the national copy built by `../ingest`, and
every answer says how many notices in the window have not been scored yet.

The look-first rank is the same number as the map's rank card and the stored scores: all three use
`src/services/screenNotice.ts` (see `../docs/architecture.md`). It orders a work list; it is not a measure of risk
and not a finding that a notice is unlawful. Point values are untuned first guesses (20 known notices from 3 disputes and 48 random notices so far). Layers that could not be read are listed as "not measured".

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8787 | Port to listen on (the Fly config sets 8080) |
| `PLATFORM_URL` | `https://eko-guard-live.vercel.app` | Address used in `open_in_platform` links |
| `DATABASE_URL` | unset | Turns on `rank_notices` and `region_summary` |
| `RATE_PER_MIN` | 60 | Requests a minute per client IP |

No sign-in: the server only reads public data. `GET /healthz` returns `ok`.

## Deploy so others can use it

A scan can take up to about 20 s, so it runs as a long-lived server (Fly.io config included), not as serverless functions.
Fly has no free tier for new accounts; with `auto_stop_machines` the machine only runs while in use, so light use costs
a few dollars a month at most. Any host that runs a Docker container works (`Dockerfile`; the build context is the repo
root).

```powershell
fly auth login
fly apps create cumulus-mcp --org personal
fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false
curl https://cumulus-mcp.fly.dev/healthz                       # ok
cd mcp; npm run smoke -- https://cumulus-mcp.fly.dev/mcp      # same checks against the live URL
```

To turn on the database tools, build the national copy (see `../ingest/README.md`), then set the secret in your own
terminal: `fly secrets set DATABASE_URL=... --app cumulus-mcp`.

## Connect from claude.ai

Settings, Connectors, Add custom connector, URL `https://cumulus-mcp.fly.dev/mcp`. Anyone with the URL can add it
the same way. From Claude Code: `claude mcp add --transport http cumulus https://cumulus-mcp.fly.dev/mcp`.
