# Cumulus MCP server

Lets Claude ask questions about Estonian forest felling notices, using the same scoring code as the map.
Public data only. A screening aid, not a legal finding.

**Find with the MCP, look with the map.** Ask Claude which notices deserve a look. Every notice it returns has an
`open_in_platform` link that opens that notice on the Cumulus map, with the evidence and the layers.

## Use it (live, nothing to install)

The server runs at **`https://cumulus-mcp.fly.dev/mcp`**. No sign-in.

- **claude.ai** (web or desktop): Customize, Connectors, Add custom connector, URL `https://cumulus-mcp.fly.dev/mcp`. On a
  Team or Enterprise plan only an Owner can add it; members then connect and switch it on. A Free plan allows one custom
  connector. In a chat, turn it on with "+", Connectors; the first tool call may ask you to allow it.
- **Claude Code**: `claude mcp add --transport http cumulus https://cumulus-mcp.fly.dev/mcp`

Then ask in plain words, for example:
- "What can't the Cumulus screen see?" (it reads the blind-spots resource)
- "Which notices in Pärnu county from the last 7 days should we look at first? Top 5 with reasons and map links."
- "Which clear-fellings were approved in the Reiu compensation area in January 2024?"
- "Scan the Luitemaa nature reserve for notices from the last 60 days. Which should I look at first?"
- "Assess permit 50000678441: why does it rank where it does? Give me the map link."
- "Overview of felling in Estonia in the last 30 days: which municipalities have the most area under notices?"

If nobody has used it for a while, the first answer takes a few seconds longer while the machine starts. A tested demo
script is in `../docs/demo.md`.

## Run it on your own computer (for development)

You need Node 20 or newer. Run these from the **repository root**, then from `mcp/`. The server bundles the map's
scoring code, so the root install is required.

```bash
npm ci                       # repo root: the map's packages
cd mcp
npm ci
npm run build
PORT=8787 npm start          # leave this window open. PowerShell: $env:PORT=8787; npm start
```

Check it in a second window (`cd mcp`, then `npm run smoke`). It needs internet, because it asks the public map server.
All checks should say `PASS`. Connect a local Claude Code to it with
`claude mcp add --transport http cumulus-local http://localhost:8787/mcp`. For the two database tools, start it with
`DATABASE_URL="$(cat ~/.cumulus-db-url)" PORT=8787 npm start`.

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
and not a finding that a notice is unlawful. Point values are untuned first guesses (153 known notices from 28 disputes (many unconfirmed candidates) and 48 random notices so far). Layers that could not be read are listed as "not measured".

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8787 | Port to listen on (the Fly config sets 8080) |
| `PLATFORM_URL` | `https://eko-guard-live.vercel.app` | Address used in `open_in_platform` links |
| `DATABASE_URL` | unset | Turns on `rank_notices` and `region_summary` |
| `RATE_PER_MIN` | 60 | Requests a minute per client IP |
| `RATE_PER_DAY` | 1500 | Requests a day per client IP |
| `GLOBAL_PER_MIN` | 300 | Requests a minute from all clients together |

No sign-in: the server only reads public data and the stored scores, so anyone with the address can use it; share it with people you trust, since heavy use spends the database's free compute hours. `GET /healthz` returns `ok`.

## Deploy

Live on Fly.io as `cumulus-mcp`: one machine (shared CPU, 1 GB) in Stockholm that stops when idle, so it costs nothing
while unused; if it ran all month it would be about $6.70. A scan can take up to about 20 s, so it runs as a long-lived
server, not as serverless functions. Any host that runs a Docker container works (`Dockerfile`; the build context is the
repo root). Day-to-day running is in `../docs/operations.md`.

Run from the repository root:

```bash
fly apps create cumulus-mcp --org personal                     # once
{ printf 'DATABASE_URL='; cat ~/.cumulus-db-url; } | fly secrets import --app cumulus-mcp --stage   # turns on the database tools
fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false
curl https://cumulus-mcp.fly.dev/healthz                       # ok
cd mcp && npm run smoke -- https://cumulus-mcp.fly.dev/mcp     # every line PASS
```

The secret is read from the file and piped in, so it never appears on a command line or in shell history. Redeploy after
any change to `src/services/` or `mcp/`, so the MCP scores with the same rules as the map.
