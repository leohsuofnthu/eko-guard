# Architecture

**In one line:** one scoring core, three ways in. The map, the MCP server and the national pipeline all score a notice
with the same code (`src/services/`), so a notice gets the same rank wherever you look at it.

The diagrams follow the [C4 model](https://c4model.com) at three zoom levels: who uses the system (Context), the
deployable parts (Containers), and the parts of the scoring core (Components). They are Mermaid flowcharts in C4
colours, so GitHub draws them: dark blue = person, blue = container, green = the shared scoring core, grey = outside
system, dashed box = the Cumulus boundary.

## 1. Context: who uses it, and what it reads

```mermaid
flowchart TB
  analyst["<b>Forest watcher</b><br/><i>[Person]</i><br/>NGO staff or a journalist who<br/>follows felling notices"]:::person
  asker["<b>Claude user</b><br/><i>[Person]</i><br/>Asks which notices<br/>deserve a look"]:::person
  claude["<b>Claude</b><br/><i>[External system]</i><br/>Claude Code or claude.ai"]:::ext
  cumulus["<b>Cumulus</b><br/><i>[Software system]</i><br/>Screens Estonian felling notices:<br/>what surrounds each one,<br/>and which to look at first"]:::system
  geo["<b>Estonian public GeoServer</b><br/><i>[External system]</i><br/>Metsaregister notices and stands,<br/>EELIS designated areas and species,<br/>ETAK roads (public WFS)"]:::ext
  osm["<b>OpenStreetMap Nominatim</b><br/><i>[External system]</i><br/>Place names to coordinates"]:::ext
  s2["<b>Sentinel-2 imagery</b><br/><i>[External system]</i><br/>Recent scenes via earth-search STAC"]:::ext

  analyst -- "Opens a notice on the map" --> cumulus
  asker -- "Asks in plain words" --> claude
  claude -- "Calls tools<br/>[MCP over HTTP]" --> cumulus
  cumulus -- "Reads layers<br/>[WFS, CQL]" --> geo
  cumulus -- "Looks up places" --> osm
  cumulus -- "Fetches scenes, on request" --> s2

  classDef person fill:#08427b,stroke:#052e56,color:#fff
  classDef system fill:#1168bd,stroke:#0b4884,color:#fff
  classDef ext fill:#8a8a8a,stroke:#6b6b6b,color:#fff
```

## 2. Containers: the deployable parts

```mermaid
flowchart TB
  analyst["<b>Forest watcher</b><br/><i>[Person]</i>"]:::person
  claude["<b>Claude</b><br/><i>[External system]</i><br/>MCP client"]:::ext

  subgraph cumulus["Cumulus [software system]"]
    direction TB
    map["<b>Map</b><br/><i>[Container: React, Vite, Leaflet on Vercel]</i><br/>Pick a notice: surroundings, evidence,<br/>look-first rank card. /api/* is proxied<br/>to the GeoServer"]:::container
    mcp["<b>MCP server</b><br/><i>[Container: Node, MCP SDK on Fly.io]</i><br/>Search, assess and scan notices;<br/>links each one to the map"]:::container
    ingest["<b>National pipeline</b><br/><i>[Container: Node CLI, nightly GitHub Action]</i><br/>Copies every notice into Postgres<br/>and scores it"]:::container
    core["<b>Scoring core</b><br/><i>[Library: TypeScript, src/services]</i><br/>One notice screen and the look-first rank.<br/>Bundled into the three above"]:::core
    db[("<b>National copy</b><br/><i>[Container: Postgres]</i><br/>Notices, stands, regions,<br/>stored scores")]:::container
    tree["<b>Tree-cover service</b><br/><i>[Container: Python on Fly.io]</i><br/>Open land around a notice<br/>on a recent image, on request"]:::container
  end

  geo["<b>Estonian public GeoServer</b><br/><i>[External system]</i><br/>Metsaregister, EELIS, ETAK (WFS)"]:::ext
  s2["<b>Sentinel-2 imagery</b><br/><i>[External system]</i><br/>STAC"]:::ext

  analyst -- "Uses<br/>[HTTPS]" --> map
  claude -- "Calls tools<br/>[MCP over HTTP]" --> mcp
  map -.-> core
  mcp -.-> core
  ingest -.-> core
  core -- "Reads layers<br/>[WFS]" --> geo
  ingest -- "Writes notices and scores<br/>[SQL]" --> db
  mcp -- "County work lists<br/>[SQL, optional]" --> db
  map -- "Starts a check<br/>[HTTPS]" --> tree
  tree -- "Fetches scenes" --> s2

  classDef person fill:#08427b,stroke:#052e56,color:#fff
  classDef container fill:#1168bd,stroke:#0b4884,color:#fff
  classDef core fill:#2e7d32,stroke:#1b5e20,color:#fff
  classDef ext fill:#8a8a8a,stroke:#6b6b6b,color:#fff
  style cumulus fill:transparent,stroke:#555,stroke-dasharray:6 4
```

Dashed arrows mean "bundled at build time". The scoring core is a library, not a service: each container bundles it at build time. That keeps the three entry
points in step, and it is why the MCP and ingest builds need the root `npm ci`.

## 3. Components: inside the scoring core

```mermaid
flowchart LR
  callers["<b>Map · MCP · Ingest</b><br/><i>[Containers]</i>"]:::container

  subgraph core["Scoring core [src/services]"]
    direction LR
    lookup["<b>permitLookup</b><br/>loadPermit: one notice by number, valid register then archive"]:::comp
    fetch["<b>fetchScreeningData</b><br/>Pressure, context and designated areas, with the map's box sizes"]:::comp
    screen["<b>screenNotice</b><br/>Runs every step on loaded data. Pure: no fetching"]:::key
    subgraph steps[" "]
      direction TB
      pressure["<b>accumulatedImpact</b><br/>Cutting already around; tiers, facts, gaps, suggested action"]:::comp
      context["<b>contextLayers</b><br/>Nesting peace, water, roads, old stands, sea shore, decision text"]:::comp
      conc["<b>designationConcentration</b><br/>How much of each designated area is under notices, as of approval"]:::comp
      rank["<b>triageRank</b><br/>The look-first rank and its reasons. One formula everywhere"]:::comp
    end
  end
  geo["<b>Public GeoServer</b><br/><i>[External system]</i>"]:::ext

  callers --> lookup
  callers --> fetch
  callers --> screen
  lookup -- "WFS" --> geo
  fetch -- "WFS" --> geo
  screen --> pressure
  screen --> context
  screen --> conc
  screen --> rank

  classDef container fill:#1168bd,stroke:#0b4884,color:#fff
  classDef comp fill:#85bbf0,stroke:#5d82a8,color:#0b2540
  classDef key fill:#2e7d32,stroke:#1b5e20,color:#fff
  classDef ext fill:#8a8a8a,stroke:#6b6b6b,color:#fff
  style core fill:transparent,stroke:#555,stroke-dasharray:6 4
  style steps fill:transparent,stroke:transparent
```

Who calls what:

| Entry point | Loads data with | Scores with |
| --- | --- | --- |
| Map (`src/hooks/useFocusAnalysis.ts`) | React hooks, step by step, so the card fills in as layers arrive | The same step functions one by one (it can also re-weight with tree cover) |
| MCP `assess_permit`, `scan_recent_notices` | `loadPermit` + `fetchScreeningData` | `screenNotice` |
| Ingest `score` | `loadPermit` + `fetchScreeningData`; neighbouring notices come from Postgres | `screenNotice` |

If you change a scoring step, change it in `src/services/`, then run `npx vitest run`, `npm run smoke` (MCP) and
`npm run calibrate` (ingest), and bump `SCORE_VERSION` in `ingest/src/score.ts` so stored scores are redone.

## 4. The main flow: find with the MCP, look with the map

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant C as Claude
  participant M as MCP server
  participant G as Public GeoServer
  participant W as Map (browser)

  U->>C: "Clear-felling in the Reiu compensation area, January 2024?"
  C->>M: search_notices_by_criteria(area_name, dates)
  M->>G: area boundary by name (EELIS), notices in its box (Metsaregister)
  M-->>C: notices inside the boundary, each with an open_in_platform link
  C->>M: assess_permit(50000678441)
  M->>G: pressure, context, designated areas
  M-->>C: tiers, look-first rank with reasons, facts, gaps
  C-->>U: short answer and links
  U->>W: opens /?permit=50000678441
  W->>G: same layers, same scoring core
  W-->>U: map, evidence and the same rank card
```

## Design choices

- **Public data only.** No sign-in anywhere; nothing private is stored. Layers that need a login (HTTP 401) are listed
  as blind spots, not guessed.
- **A layer that fails to load reads "not measured", never "none".** The rank lists these under `not_measured`.
- **Old notices are judged as of their approval date** (concentration in designated areas), not by what happened since.
- **The rank orders a work list.** It is not a risk measure and not a legal finding. Point values are untuned first
  guesses: 20 known notices from 3 disputes and 48 random notices so far.
- **No cache service.** The public server answers a repeat request in about 0.2 s, and the MCP keeps results for an hour
  in memory. A shared cache (Redis) only pays off with several MCP machines.
