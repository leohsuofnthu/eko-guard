# Cumulus as a remote MCP server: spike report

Date: 2026-11-07. Prototype: `scratchpad/mcp-spike/` (server.ts, client.ts, client2.ts). App code untouched.

## Verdict

**Feasible, and cheap.** A working stateless streamable-HTTP MCP server with 4 tools runs today. Two of them reuse the app's scoring code unchanged (`fetchPressureNear`, `computeAccumulatedImpact`, `fetchContext`, `readContext`, `designationConcentration`, `assessImpact`). The official SDK client and the real Claude Code client both connected to it. A user adds one URL in their own Claude and asks questions with their own account; we hold no keys and pay no model cost.

**MVP effort: about 4 to 5 working days** to a public, rate-limited, documented connector (prototype is ~180 lines and took hours). Add 2 to 3 days if we want the inline map (MCP App). Directory listing is optional and adds review time we don't control.

## Verified facts (with sources)

| Question | Answer | Source |
|---|---|---|
| Who can add a custom remote connector? | Free (limit one), Pro, Max, Ultra, Team, Enterprise. On Team only Owners/Primary Owners add it, then members connect individually; on Enterprise Owners or a custom role. | [Claude help: get started with connectors](https://support.claude.com/en/articles/11175166-getting-started-with-connectors-on-claude-ai) |
| Transport | Streamable HTTP (single endpoint). Legacy HTTP+SSE still works but is being deprecated. | [Claude: build an MCP server](https://claude.com/docs/connectors/building), [MCP transports spec](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports) |
| Stateless allowed? | Yes. `Mcp-Session-Id` is optional ("MAY"). Servers must validate `Origin`. | MCP transports spec |
| Auth options | OAuth 2.0 (DCR or CIMD), no authentication (supported by default), static header credential (beta, limited orgs). Lazy auth: some tools open, sign-in only when needed. | [Claude: authentication](https://claude.com/docs/connectors/building/authentication.md) |
| Callback / IPs | Hosted apps use `https://claude.ai/api/mcp/auth_callback`. Claude's calls come from `160.79.104.0/21`. Server must be publicly reachable. | same page; help article above |
| Size limits | claude.ai and Desktop: about 150,000 characters per tool result. Claude Code: 25,000 tokens (warns at 10,000), `MAX_MCP_OUTPUT_TOKENS` to raise. | Claude build page; [Claude Code MCP docs](https://code.claude.com/docs/en/mcp) |
| Timeout | claude.ai and Desktop: 240 s per tool call. Claude Code: `MCP_TOOL_TIMEOUT`. | Claude build page |
| Maps or only text? | Text and image results work everywhere. **MCP Apps** can render interactive UI (a map, a chart) inline in claude.ai, Desktop and others; the user must click Allow. Needs a UI resource and a per-server `ui.domain`. Not built in the prototype. | [MCP Apps getting started](https://claude.com/docs/connectors/building/mcp-apps/getting-started.md) |
| Using a subscription login instead of an API key | Anthropic does not permit third-party developers to offer Claude.ai login or route requests through Free/Pro/Max credentials; developers use API keys. A user adding our MCP server in their own Claude is the allowed route, because the user's own Claude makes the model calls and we never see credentials. | [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), reported by The Register |
| Nominatim | Max 1 request/s for the whole app, valid User-Agent required, cache results, heavy use discouraged, may be withdrawn. | [OSMF policy](https://operations.osmfoundation.org/policies/nominatim/) |
| Vercel duration | With Fluid compute: default 300 s on Hobby, Pro and Enterprise; max 300 s Hobby, 800 s Pro. | [Vercel docs](https://vercel.com/docs/functions/configuring-functions/duration) |

**Not verified:** (1) Whether the web claude.ai "Add custom connector" dialog shows plan-specific limits beyond the help article (I could not open the "building custom connectors" support article; the claude.com docs above covered it). (2) Metsaregister, EELIS and ETAK licence text: I did not re-read it in this spike; the "CC BY 4.0" note in tool output follows the earlier project work and must be checked against each dataset's page before launch. (3) Real behaviour inside claude.ai: I tested with the SDK client and Claude Code (`claude mcp list` showed Connected), not with the claude.ai custom-connector dialog, which needs a public URL. (4) Whether Claude asks for per-call approval for our read-only tools; read-only annotations should help but this is untested.

## Tool design

Rule: **code computes, Claude explains.** Tools return facts, tiers and gaps; Claude only chooses tools and writes the answer. Scores never come from model reasoning.

| Tool | Purpose | Input | Output | Built |
|---|---|---|---|---|
| `geocode_place` | Place name to coordinates (Nominatim, cached 24 h) | `query` (2 to 120 chars) | up to 3 {name, lat, lon} | yes |
| `get_permit` | Facts for one notice: type, area, dates, centre, map link, decision excerpt | `permit_id` (validated pattern) | small JSON, about 1 KB | yes |
| `assess_permit` | Full Cumulus screening: pressure tier and percentile, sensitivity and reasons, facts, gaps, next step, days left to dispute | `permit_id`, `radius_km` 1 to 5, `window_years` | JSON about 2.2 KB | yes |
| `permits_near` | Notices around a point, newest first | `lat`, `lon`, `radius_km`, `since_year`, `limit` ≤ 50 | rows with id, date, type, area, distance | yes |
| `designations_at` | Which protected, Natura, bird, peat or compensation areas contain or touch a point or notice, with notice concentration | `lat`,`lon` or `permit_id` | list with name, type, area, share under notices | design only (code exists in `designationConcentration` and `zonesAround`) |
| `nesting_water_roads_at` | Nesting-peace share, shore and water zones, road density for a notice | `permit_id` | the `ContextReading` | design only (already inside `assess_permit` facts) |

Answering "is there a recent permit overlapping or close to water or a protected area": Claude calls `geocode_place`, then `permits_near`, then `assess_permit` on the interesting ids. A dedicated `permits_in_designation(area_name, since)` tool would answer the exact question in one call and is the first thing I would add.

**The slow national query is avoided by design.** The app's national Metsaregister listing (sorted, 10+ s) is never called. Every tool uses either a bbox query or a CQL filter on one notice number. Measured below.

## Prototype results (real, run 2026-11-07)

Server: Node 22, Express 5, SDK 1.32.2, stateless (`sessionIdGenerator: undefined`, JSON responses), fresh server object per request. Fetch shim maps the app's `/api/geoserver`, `/api/eelis`, `/api/metsaregister` to `https://gsavalik.envir.ee/geoserver`. Bundled with esbuild (2.9 MB CJS, includes turf).

Tests: SDK client, plus `claude mcp add --transport http` then `claude mcp list` → "Connected".

| Call | Time | Size |
|---|---|---|
| `tools/list` | n/a | 2.2 KB |
| `geocode_place "Laulasmaa"` | 0.2 s | 0.1 KB |
| `get_permit 50001249758` (Rahula-Napanurga) | 0.8 s | 1.1 KB |
| `assess_permit 50001249758` first call | 3.2 s | 2.2 KB |
| same, repeated (in-process cache) | 8 ms | 2.2 KB |
| `permits_near` 2 km box | 0.5 s | 1.0 KB (5 rows) |
| 4 `assess_permit` calls in parallel (Reiu, Ikla, Haanja ×2) | 4.5 s total, 2.7 to 4.5 s each | 2.0 to 2.4 KB |
| unknown permit id | 2.0 s | 55 B |
| malformed id `1; DROP` | rejected by schema before any request | error -32602 |
| process cold start to healthy | 0.2 s | n/a |

Sample `assess_permit` output for the real notice 50001249758 (approved 2026-11-06, 2.08 ha thinning in Rahula-Napanurga hoiuala): pressure tier low (percentile 59), sensitivity medium ("1 protected bird species recorded within 1 km"), 7 facts (for example "625 forest notices since 2018 within 3 km (771 ha, up to 27% of the circle, nearest 0.1 km)", "Rahula-Napanurga loodusala (214 ha): notices since 2018 cover up to 1% (2 ha), 0% in the last 6 months"), 5 gaps, "Worth a quick look at the notice.", 29 days left to dispute.

Output is far inside every limit (about 2 KB against 150,000 characters and 25,000 tokens).

Findings worth knowing:
- Rahula-Napanurga: the decision text says the felling is in a hoiuala with protected status and partly in a category II area. The tool surfaces the loodusala fact but the tier is "low". That is the existing scoring, not an MCP problem, but a model reading only the tier could understate it. Return the decision-text excerpt in `assess_permit` (it is in `get_permit`) so Claude can quote it.
- The four controversial-case permits (Reiu, Ikla, Haanja) come back "low" tier on notice records alone; the satellite check, which is not in this build, is part of how the app tells them apart. Decide whether to expose the tree-cover job to the server (see plan).
- Nominatim found "Laulasmaa" but not the sub-village "Rahula, Lääne-Harju" or "Napanurga, Lääne-Viru". Expect misses on small place names; the tool says so and Claude should ask for a better name.
- `permits_near` uses the app's bbox, so it can list notices slightly beyond the stated radius (I filter to radius + 0.5 km). Tighten to an exact circle before launch.

## Deployment comparison

| Option | Cold start | Timeout vs our calls | Fit |
|---|---|---|---|
| **Vercel function** (Node, Fluid) | Measured 0.2 s for the process locally; platform cold start adds some hundreds of ms (not measured). | 300 s default, plenty for 3 to 5 s calls and even a 45 s fallback. | Easiest: same account as the app, rewrites already exist. In-memory cache is per instance (Fluid reuses instances, so it works partly). Needs a rate limit store (Upstash/KV). Bundle 2.9 MB is fine. |
| **Fly.io / Render small VM** | None when always on (Render free tier sleeps; paid does not). | No platform limit. | Best for a shared in-process cache and simple IP rate limiting. About 5 to 10 USD/month. Extra service to run. |
| Cloudflare Workers | Very fast | CPU limits; turf and the scoring bundle may not fit or run | Not recommended for this code without porting. |

My recommendation: **Vercel first** (least new infrastructure, matches the 3 to 5 s profile), move to Fly if the cache hit rate or rate limiting becomes painful.

Caching: notice facts 1 h, assessments 1 h, geocodes 24 h (required by Nominatim policy). The public WFS is the real bottleneck: each `assess_permit` makes about 11 WFS calls (5 notice/pressure layers, 4 context layers, 7 zone layers, 2 permit lookups). Cap concurrency and cache hard.

Abuse protection: no auth means anyone with the URL can call it and indirectly load the state's GeoServer. Mitigations: per-IP and global rate limit (note Claude's calls all come from `160.79.104.0/21`, so per-IP limiting would throttle all users together; limit per `Mcp-Session`-less client is not possible, so use a global budget plus per-tool budgets), strict input schemas (done), read-only tools only, request body cap (100 KB, done), `Origin` validation, timeouts on upstream fetches, a kill switch. The better long-term option is OAuth (free sign-in) so limits are per user; it costs 2 to 3 more days.

Data licences and attribution: each result carries a source and "screening aid only" line. The notice, EELIS and ETAK datasets are public via WFS; confirm licence terms per dataset (unverified here). Nominatim data is ODbL and must be attributed.

## Risks

1. **GeoServer load and availability** (biggest): the server depends on `gsavalik.envir.ee` with no SLA; heavy use could get us blocked. Mitigate with caching, concurrency caps, and a short email to Keskkonnaamet/RMK (fits the data request document).
2. **Anonymous access and rate limits** (above).
3. **Misleading answers**: the model may rephrase "low" as "safe". Keep gaps and the disclaimer in every result and make the tool descriptions say "not a legal finding".
4. **Nominatim fragility** for small Estonian places; consider the Maa-amet address service later.
5. **Satellite check missing** in this build, so tiers can differ from the map.
6. Custom connector setup friction: Team and Enterprise users need an Owner to add it; Free users get one connector.

## Build plan (MVP, about 4 to 5 days)

1. Day 1: move `server.ts` into the repo (`mcp/`), add proper build script; Vercel function route `/api/mcp` with `maxDuration` set; add read-only annotations and clear tool descriptions; exact-circle filter in `permits_near`.
2. Day 1 to 2: add `permits_in_designation` and `designations_at`; return decision-text excerpt in `assess_permit`; compact "summary" field so Claude leads with the right sentence.
3. Day 2: rate limiting and budgets (KV store), upstream timeouts and retries, concurrency cap, `Origin` check, structured logs with no personal data.
4. Day 3: decide on satellite: either call the existing tree-cover job server over HTTP (needs it hosted and secured) or ship without and label clearly.
5. Day 3 to 4: test as a real custom connector in claude.ai (Free and Pro, plus a Team owner) and in Claude Code; write a one-page "add Cumulus to your Claude" guide with 5 example questions.
6. Day 4 to 5: licence check per dataset, attribution text, privacy note, monitoring; announce.
7. Optional later: MCP App with a Leaflet map of the notice and neighbours (2 to 3 days); OAuth for per-user limits (2 to 3 days); directory submission.

## Files

- Server: `/tmp/claude-0/-home-claude/0a5becbb-d21f-5553-a8e9-0cded59a5fd2/scratchpad/mcp-spike/server.ts`
- Clients: `.../mcp-spike/client.ts`, `.../mcp-spike/client2.ts`
- Run: `node_modules/.bin/esbuild server.ts --bundle --platform=node --format=cjs --outfile=server.cjs` (with `NODE_PATH=../app/node_modules`), then `PORT=8787 node server.cjs`.
