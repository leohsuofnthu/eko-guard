# Cumulus MCP server

Lets Claude (or any MCP client) ask questions about Estonian forest felling notices
using the same scoring code as the map (`../src/services`). Public data only.
Screening aid, not a legal finding.

Tools: `get_permit`, `assess_permit`, `permits_near`, `geocode_place`,
`search_notices_by_criteria`, `scan_recent_notices`.
Resource: `forestry://meta/blind-spots` (read before writing any conclusion).

```
cd mcp
npm install
npm run build
PORT=8787 npm start      # POST /mcp (stateless streamable HTTP), GET /healthz
npm run smoke            # in a second shell; needs network access to the public GeoServer
```

Connect from claude.ai as a custom connector once the server has a public HTTPS URL.
