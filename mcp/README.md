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
- "Search for clear-felling notices near Ontika in the last 90 days."
- "Assess permit 50000436647 and give me the map link."
- "What does the screen not see?" (it reads the blind-spots resource)

claude.ai on the web cannot reach `localhost`. To use it there, give the server a public address (see Deploy).

## Tools

| Tool | What it does | Needs the database? |
| --- | --- | --- |
| `get_permit` | One notice by number: facts, tier, map link | No |
| `assess_permit` | Full evidence list and tiers for a notice | No |
| `permits_near` | Notices around a point | No |
| `geocode_place` | Place name to coordinates | No |
| `search_notices_by_criteria` | Filter by area, type, size, date | No |
| `scan_recent_notices` | Recent notices in an area, quick screen | No |
| `rank_notices` | A county's or municipality's work list, highest rank first | **Yes** |
| `region_summary` | Counts and concentration for a county or municipality | **Yes** |

Resource: `forestry://meta/blind-spots`. Claude reads it before drawing conclusions.

The two database tools only appear when `DATABASE_URL` is set. They read the national copy built by `../ingest`, and
every answer says how many notices in the window have not been scored yet.

The rank is an ordering for a work list, not a measure of risk. Layers that could not be read are listed as "not measured".

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8787 | Port to listen on (the Fly config sets 8080) |
| `PLATFORM_URL` | `https://eko-guard-live.vercel.app` | Address used in `open_in_platform` links |
| `DATABASE_URL` | unset | Turns on `rank_notices` and `region_summary` |
| `RATE_PER_MIN` | 60 | Requests a minute per client IP |

No sign-in: the server only reads public data. `GET /healthz` returns `ok`.

## Deploy so others can use it

Calls can take 10 to 60 s, so it runs as a long-lived server (Fly.io config included), not as serverless functions.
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
