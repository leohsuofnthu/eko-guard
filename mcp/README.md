# Cumulus MCP server

Lets Claude (or any MCP client) ask questions about Estonian forest felling notices
using the same scoring code as the map (`../src/services`). Public data only.
Screening aid, not a legal finding.

Tools: `get_permit`, `assess_permit`, `permits_near`, `geocode_place`,
`search_notices_by_criteria`, `scan_recent_notices`. With `DATABASE_URL` set (the national copy built by
`../ingest`) also `rank_notices` (triage list for a county or municipality) and `region_summary`.
Resource: `forestry://meta/blind-spots` (read before writing any conclusion).

**Find with the MCP, look with the map.** Every notice the tools return has an `open_in_platform` link
(`<platform>/?permit=<notice number>`). It opens that notice on the Cumulus map, old and archived ones too, with the
evidence list and the layers: nearby cutting, nesting peace, old pine and spruce, sea-shore and water zones.
`PLATFORM_URL` sets the address (default `https://eko-guard-live.vercel.app`).

```
cd mcp
npm install
npm run build
PORT=8787 npm start      # POST /mcp (stateless streamable HTTP), GET /healthz
npm run smoke            # in a second shell; needs network access to the public GeoServer
```

Connect from claude.ai as a custom connector once the server has a public HTTPS URL.

## Deploy (Fly.io)

The MCP runs as its own Fly app, next to the tree-cover job server. Calls can take 10 to 60 s, so a
long-running server fits better than serverless functions. Build context is the repo root because the
server bundles `../src`.

```
fly auth login
fly apps create cumulus-mcp --org personal
fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false
curl https://cumulus-mcp.fly.dev/healthz                      # ok
(cd mcp && npm run smoke -- https://cumulus-mcp.fly.dev/mcp)   # same checks against the live URL
```

To switch on the stored-copy tools: `fly secrets set DATABASE_URL=... --app cumulus-mcp` (also set `PLATFORM_URL` if the map is on another address).

Limits: 60 requests a minute per client IP (`RATE_PER_MIN` to change). No sign-in: the server only reads public data.

## Connect from claude.ai

Settings, Connectors, Add custom connector, URL `https://cumulus-mcp.fly.dev/mcp`. Then ask, for example:
"What was approved near Haanja in the last 30 days that is worth a look?"
