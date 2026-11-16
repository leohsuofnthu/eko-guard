# Cumulus

**What gathers around every forest felling permit in Estonia: nearby cutting, mining, peat, protected species and what the satellite sees now.**

Cumulus is a screening aid for people who watch forest felling notices (for example staff of an environmental NGO). Pick a notice and it shows what else surrounds it, how that compares with other notices, what could be harmed, and, on request, how much of the forest around it is already open land on a recent satellite image. It is built to answer "where should we look first?", not "is this legal?".

*Formerly EKO-Guard. The live demo and GitHub addresses below still carry the old name until they are moved.*
[Live demo](https://eko-guard-live.vercel.app) · [GitHub](https://github.com/leohsuofnthu/eko-guard)

> **A screening aid, not a legal finding.** The scores use untuned first-guess weights, checked so far on 40 contested notices from 5 disputes. Read the notice and the Board's reason, and check the site, before acting on any tier.

## How it works

```mermaid
flowchart LR
  a["<b>1. Every night</b><br/>collect the new felling<br/>permits from the state<br/>forest register"]
  b["<b>2. Look around each one</b><br/>protected area? cutting nearby?<br/>old forest? nesting season?"]
  c["<b>3. Make a look-first list</b><br/>points for each reason,<br/>reasons shown"]
  d["<b>4. People decide</b><br/>on the map, by following<br/>an area, or by asking Claude"]
  a --> b --> c --> d
  classDef step fill:#2f6b4a,stroke:#1f4a33,color:#fff
  classDef you fill:#2c5577,stroke:#1d3c56,color:#fff
  class a,b,c step
  class d you
```

Two parts use AI: **Claude** answers questions in plain words, looking everything up in Cumulus rather than inventing
numbers, and a **satellite model** shows whether the forest around a permit is still standing (right about 8 times in
10). The order of the list is **not** AI: it is written rules, each shown with its reason, and it is a to-do order, not
a verdict. For engineers, the full diagrams are in [`docs/architecture.md`](docs/architecture.md).

## Use it

| You want to | Go to |
| --- | --- |
| Look at permits on the map | [eko-guard-live.vercel.app](https://eko-guard-live.vercel.app) |
| Understand how it works, in plain words | [The help page](https://eko-guard-live.vercel.app/help/), also linked as "How it works" in the map |
| Ask Claude about permits | Add `https://cumulus-mcp.fly.dev/mcp` as a custom connector (Customize, Connectors) or in Claude Code. See [`mcp/README.md`](mcp/README.md) |
| Open one permit directly | `/?permit=<number>`, for example `/?permit=50000436647`. Archived and old notices work too |
| Follow a protected area | The Areas tab: star it, or add its feed to a feed reader |

## Documentation

| Read this | For |
| --- | --- |
| [Help page](public/help/index.html) | Users: using the map, what the rank means, the satellite check, asking Claude, a glossary |
| [`docs/architecture.md`](docs/architecture.md) | How the parts fit together: C4 diagrams, the main flow, the nightly flow, design choices |
| [`docs/scoring.md`](docs/scoring.md) | The look-first rank and its calibration, sensitivity, concentration, pressure, baselines |
| [`docs/satellite.md`](docs/satellite.md) | The tree-cover model: training, accuracy, limits, running it, its API |
| [`docs/data-sources.md`](docs/data-sources.md) | Every outside source and its terms |
| [`docs/operations.md`](docs/operations.md) | Running the live system: what runs where, health checks, failures, secrets, cost, setting up from scratch, turning it off |
| [`mcp/README.md`](mcp/README.md) | The MCP server: connecting, tools, settings, deploying |
| [`ingest/README.md`](ingest/README.md) | The national pipeline: database, nightly job, commands, the list and the area report |
| [`docs/demo.md`](docs/demo.md) | A tested demo script |
| [`CLAUDE.md`](CLAUDE.md) · [`TODO.md`](TODO.md) | Commands and rules for working on the code · what is left |

## Status

Everything below is live as of 16 November 2026. How it runs, and what to do when it breaks: [`docs/operations.md`](docs/operations.md).

| Area | State |
| --- | --- |
| Map: live permits, habitat overlap, queue, permit panel, layers, basemaps, deep links, responsive layout | Live |
| Look-first rank card, old-forest and sea-shore layers | Live. The rank is an untuned first guess, checked on 40 known notices from 5 disputes (19 of them unconfirmed candidates) and 48 random notices |
| "Look first" list on the map | Live. The nightly job writes `rank-feed.json`: the top 400 scored notices still open to challenge, with reasons. 6,578 of the 6,579 notices of the last 30 days are scored |
| "Areas" tab and feeds | Live. The nightly job writes `areas.json` and 661 Atom feeds: 646 designated areas of 10 ha or more with notices since 2018. Watching lives in the reader's browser. Nobody has tried the feeds with a feed reader or a feed-to-email service yet |
| Pressure and Sensitivity tiers from records (notices, clearcuts, mining, peat, species) | Live, compared with a baseline of 63 other felling notices (see [`docs/scoring.md`](docs/scoring.md)) |
| Satellite check (on request) | Live (`cumulus-tree.fly.dev`). Satellite-aware tiers work for scenes from summer **2026**, the year the baselines were measured; other years fall back to records only. Seen end to end on one Haanja permit; not validated |
| MCP server | Live at `https://cumulus-mcp.fly.dev/mcp`: 9 tools, including the county work lists from the database. No sign-in |
| National database and nightly job | Live: Neon Postgres in Frankfurt (930,084 notices since 2016-11-09, 582 MB) and a GitHub Actions job every night |
| Validation | Satellite model: 20 hand-inspected patches in one region. Rank: 20 contested notices, of which 16 are one forest. Tiers: none against contested notices |

## The three parts

| Part | What it is | Who uses it |
| --- | --- | --- |
| **Map** (`src/`) | The website: pick a permit, see what surrounds it and why it ranks where it does | Anyone, in the browser |
| **MCP server** (`mcp/`) | Lets Claude search and rank permits, with a link that opens each one on the map | Anyone with Claude |
| **National pipeline** (`ingest/`) | Keeps every permit since November 2016 in Postgres and scores the new ones each night | Runs by itself on GitHub Actions |

A Python service (`pipeline/`) runs the satellite check. All of them score with one shared library, so a permit gets the
same rank everywhere.

## Repository layout

Diagrams and design choices are in [`docs/architecture.md`](docs/architecture.md).

```
src/                      React + TypeScript + Tailwind v4 + Leaflet, static build
  App.tsx                 state, region and window, the selected permit
  hooks/useFocusAnalysis  everything about the selected permit (records, satellite, assessment), shared by map and panel
  services/               screenNotice (one notice screen, used by MCP and ingest), permitLookup, accumulatedImpact (scoring),
                          triageRank (look-first rank), contextLayers, pressureLayers (WFS),
                          treeCover (job client), triage (queue),
                          spatialEngine, riskScorecard, heatClusters
  components/alerts       the queue and the permit panel
  components/map          map, layers menu, clipped satellite layers
  components/brand        mark and animated intro
  config/                 weights and tiers, baselines, basemaps, regions, habitat layers
mcp/                      MCP server (bundles src/services; needs the root npm ci)
ingest/                   national pipeline: Postgres copy, scoring, calibration
pipeline/                 Python: treecover.py (library), predict_circle.py (one circle), server.py (job API),
                          train.py, baseline.py, Dockerfile, model/
scripts/                  buildWeightedBaseline.ts
```

`/api/*` is proxied to the Estonian GeoServer because it sends no CORS headers (`vite.config.ts` in development, `vercel.json` and `render.yaml` in production).

## Development

```bash
npm ci
npm run dev        # http://127.0.0.1:5173
npm test           # 64 unit tests (vitest): scoring rules, layer readings, rank, the shared notice screen, area report
npm run build      # type-check and build
npm run lint       # oxlint
```

The MCP and the pipeline have their own checks: `npm run smoke` in `mcp/` and `npm run itest` in `ingest/`. The panel, queue, layers and narrow layout are checked by hand in a browser.

**Design.** "Spruce & Fog": spruce greens for chrome, fog greys for surfaces, ember, sun and sage kept for signals. Tokens live in `src/index.css` (`brand-*` is the green scale, `fog-*` the greys); grey text steps from `fog-400` up are at least 4.5:1 on white. Fraunces for the wordmark and large numbers, Inter for everything else. Motion (intro, panel slide, count-up, progress shimmer, layer fade) switches off for visitors who prefer reduced motion. Saved settings keep their old browser-storage keys (`eko-guard-*`) so nobody loses them.

## Known limitations and next steps

- More baseline circles (63 today), and a rebuild each summer.
- Validate: compare the tiers with notices your team actually challenged, and check the satellite against a few hundred hand-labelled cuts across years and regions.
- Young-forest class (retrain or drop), notice weighting for regrowth.
- The queue ranks by deadline and habitat overlap only; bird records, pressure and the satellite refine a permit once it is opened.
- Notice layers are capped per request (the panel says when a load is partial); a dense 5 km box can hit the archive cap.
- Distances use bounding boxes, not polygon edges, and a notice counts whole even if only its edge is inside the radius.
- Not built in Docker locally; the Fly builds are the only ones that have run.
- The MCP has no sign-in: anyone with its address can use it (60 requests a minute per address).
- GitHub starts the nightly job hours after its 01:41 UTC schedule (about 08:30 UTC in November 2026).
- Tune the look-first rank on a library of about 30 contested notices with sources (40 notices from 5 disputes so far; `ingest/cases/contested.json`).
- Not public, so not covered: exact sites of the most protected species, permanent habitats, military-land buffers.
- Rename the repository, the Vercel project and the live demo address from EKO-Guard to Cumulus.
- A summary of the situation written by an AI model (needs a backend to keep the API key).
