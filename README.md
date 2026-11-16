# Cumulus

**What gathers around every forest felling permit in Estonia: nearby cutting, mining, peat, protected species and what the satellite sees now.**

Cumulus is a screening aid for people who watch forest felling notices (for example staff of an environmental NGO). Pick a notice and it shows what else surrounds it, how that compares with other notices, what could be harmed, and, on request, how much of the forest around it is already open land on a recent satellite image. It is built to answer "where should we look first?", not "is this legal?".

*Formerly EKO-Guard. The live demo and GitHub addresses below still carry the old name until they are moved.*
[Live demo](https://eko-guard-live.vercel.app) · [GitHub](https://github.com/leohsuofnthu/eko-guard)

> **A screening aid, not a legal finding.** The scores use heuristic weights that have not been validated against contested cases. Read the notice and the Board's reason, and check the site, before acting on any tier.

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

## Start here

Cumulus has three parts that work together. **Find with the MCP, look with the map.**

| Part | What it is | Who uses it |
| --- | --- | --- |
| **Map** (`src/`) | The website: pick a notice, see what surrounds it, why it ranks where it does | Anyone, in the browser |
| **MCP server** (`mcp/`) | Lets Claude search and rank notices, and hands back a link that opens each one on the map. Live at `https://cumulus-mcp.fly.dev/mcp` | Anyone with Claude |
| **National pipeline** (`ingest/`) | Keeps every notice since November 2016 in Postgres and scores the new ones each night, so "which notices in this county deserve a look?" can be answered | Runs by itself on GitHub Actions |

| I want to... | Do this |
| --- | --- |
| Understand how it works, without the code | Open [the help page](https://eko-guard-live.vercel.app/help/) (`public/help/index.html`; diagram sources in `docs/help-diagrams.md`) |
| Look at notices on the map | Open the [live demo](https://eko-guard-live.vercel.app), or `npm ci && npm run dev` |
| Ask Claude about notices | Add `https://cumulus-mcp.fly.dev/mcp` as a custom connector in Claude (`mcp/README.md`) |
| Open one notice directly | `/?permit=<notice number>`, for example `/?permit=50000436647`. Archived and old notices work too |
| Rank a whole county | Ask Claude, for example "Which notices in Pärnu county from the last 7 days should we look at first?" |
| Run, check or fix the live system | `docs/operations.md`: what runs where, health checks, failures, secrets, cost, turning it off |
| See how it fits together | `docs/architecture.md`: C4 diagrams (context, containers, deployment, scoring core), the main flow and the nightly flow |
| Show it to someone | `docs/demo.md`: a tested demo script with the questions to ask and what comes back |
| Work on the code | `CLAUDE.md` has the commands and the rules |
| See what is left | `TODO.md` |

Quick start for the map:

```bash
npm ci
npm run dev      # http://127.0.0.1:5173
npm test         # 64 unit tests
npm run build    # type-check and build
```

## Status

Everything below is live as of 16 November 2026. How it runs, and what to do when it breaks: [`docs/operations.md`](docs/operations.md).

| Area | State |
| --- | --- |
| Map: live permits, habitat overlap, queue, permit panel, layers, basemaps, deep links, responsive layout | Live |
| Look-first rank card, old-forest and sea-shore layers | Live. The rank is an untuned first guess, checked on 20 known notices from 3 disputes and 48 random notices |
| "Look first" list on the map | Live. The nightly job writes `rank-feed.json`: the top 400 scored notices still open to challenge, with reasons. 6,578 of the 6,579 notices of the last 30 days are scored |
| "Areas" tab and feeds | Live. The nightly job writes `areas.json` and 661 Atom feeds: 646 designated areas of 10 ha or more with notices since 2018. Watching lives in the reader's browser. Nobody has tried the feeds with a feed reader or a feed-to-email service yet |
| Pressure and Sensitivity tiers from records (notices, clearcuts, mining, peat, species) | Live, compared with a baseline of 63 other felling notices (see Baselines) |
| Satellite check (on request) | Live (`cumulus-tree.fly.dev`). Satellite-aware tiers work for scenes from summer **2026**, the year the baselines were measured; other years fall back to records only. Seen end to end on one Haanja permit; not validated |
| MCP server | Live at `https://cumulus-mcp.fly.dev/mcp`: 9 tools, including the county work lists from the database. No sign-in |
| National database and nightly job | Live: Neon Postgres in Frankfurt (930,084 notices since 2016-11-09, 582 MB) and a GitHub Actions job every night |
| Validation | Satellite model: 20 hand-inspected patches in one region. Rank: 20 contested notices, of which 16 are one forest. Tiers: none against contested notices |

## Using it

1. Open the site: a short intro, then Estonia loads live permits and nature layers.
2. Pick an area and a time window in the left bar (behind the menu button on a narrow screen).
3. The right panel is a **queue**: permits on protected habitat in three groups, soonest challenge deadline first. *Closing soon* is 7 days or fewer left, *Open to challenge* is the rest of the window, *Window closed* is folded away, as is a small sample of permits with no habitat overlap. The deadline assumes a 30-day challenge period from approval (`DISPUTE_DAYS` in `src/services/riskScorecard.ts`); check the law before relying on it.
4. Tap a permit in the queue, or its polygon on the map. A link like `/?permit=50000436647` opens one directly (the address bar follows the notice you are looking at, so you can share it). The map frames the whole radius and the panel shows the two tiers, a suggested next step, the evidence, the Board's reason and what the screen cannot see. **Radius and look-back are pinned at the top of the panel.**
5. Optional: **Analyze tree cover**. The Layers menu (top right of the map, folded until you tap it) switches the imagery (Satellite or Estonian aerial) and the layers, in groups: satellite check (trees now, open land inside a notice, open land with no notice, notice outlines), nearby activity dots, and public-register context (nesting-peace stands, roads and tracks, shore and water zones; off by default). Every layer is cut to the radius; nesting peace is fetched within 2 km only.

Left = area and filters · Centre = map · Right = queue and permit panel (below the map on a narrow screen).

## What the permit panel tells you

| Part | Meaning |
| --- | --- |
| **Look-first rank** | Points for each reason this notice may deserve an early look (see below). The same number appears in the MCP list |
| **Pressure around** (Typical / Above typical / Highest) | How much cutting and extraction surrounds the permit compared with other felling notices |
| **Sensitivity** (High / Medium / None on record) | What could be harmed: habitat overlap and protected species nearby |
| **Suggested next step** | For example "Read the notice and the Board's reason, then check the site" |
| **Satellite check** | Share of the surrounding forest that has no trees on the image date, with the image date |
| **Evidence** | Raw facts with counts and nearest distance; hover a line for its source and limits |
| **Why the Board approved it** | The reason published with the notice, loaded when opened |
| **What this screen cannot see** | Known blind spots, always shown |

The two tiers are never added together: a quiet landscape with a nest next to it and a heavily cut landscape with nothing recorded are different situations.

### Look-first rank

One number, with its reasons listed, so you can see why a notice came up near the top of an MCP list. **It orders a work list. It is not a measure of risk and not a legal finding**, and the points are first guesses that have not been tuned. Layers that could not be read are listed as "not measured" and give no points.

| Reason | Points |
| --- | --- |
| Sensitivity: high / medium / low | 6 / 3 / 1 |
| Cutting pressure around: highest / above typical | 4 / 2 |
| Inside designated areas (1.5 each, up to 3 areas) | up to 4.5 |
| Nesting condition missing from the decision | 3 |
| Clear-felling | 1 |
| Share of a designated area already under notices: points for the share since 2018, the share in the last 6 months and the count in the last 90 days, added for the most affected area (capped) | up to 7 |
| Old pine or spruce stands (100+ years; 150+ adds 1) | up to 3 |
| Sea-shore building-ban or water-protection zone within 500 m | 1.5 |

The formula lives in `src/services/triageRank.ts` and is shared by the map, the MCP (`assess_permit`, `scan_recent_notices`) and the stored scores; the MCP and the stored scores reach it through one shared screen, `src/services/screenNotice.ts`. Latest check (`npm run calibrate`, 9 Nov 2026, score version v5): 20 known contested notices from 3 disputes against 48 random ones. The three Reiu notices rank 13.5 to 14.5; the Ikla notice ranks 3.5 (old pine and a sea-shore zone, no protected-area overlap, source not yet confirmed). The other 16 are notices suspended by the Tallinn Administrative Court in January 2022 (case 3-22-160, interim order, final outcome not checked): they rank 0 to 8 with a median of about 5.5, the same as the random notices. At rank 10 or more, 3 of 20 known cases are flagged and 4 of 48 random notices (8%); at rank 8 or more, 6 of 20 (30%) against 12 of 48 (25%), which is no better than chance. Random notices: median 5, 90th percentile 9.

What that says: the rank finds notices crowded inside a protected area (Reiu). It does not see what the Käo forest challenge was about: habitat of the white-tailed eagle and the three-toed woodpecker, the green network and a conflict with the municipal general plan. No public layer we use shows those, so this is a gap in the data, not something to fix by changing point values. Sixteen of the 20 are one forest and were picked by the people who challenged them, so this is a first look, not an error rate.

### Sensitivity rules (not a score)

- **High** if the permit overlaps a protected habitat layer, **or** a protected bird record lies within 200 m (a typical eagle-zone distance, an approximation). The overlap is checked for every notice, including one opened from a link or by the MCP and the stored scores, which load it on its own (`withHabitatOverlap`).
- **Medium** if a protected bird is recorded within 1 km, or five or more protected species within the radius.
- **None on record** otherwise. This is *not* "safe": exact sites of the most protected species (categories I–II) are hidden from public data.
- With a satellite result and a baseline, one level up when little mature forest is left in the circle (below the 10th percentile of sampled circles).
- **Nesting-peace stands** (Metsaregister matrix, colour from site type and stand age, not from observed nests): red on a tenth or more of the permit raises *None* to *Medium*, never to *High*, because about 1 in 4 notices has it. Red inside a protected area adds nothing (the habitat overlap already counts it). Yellow is shown as a fact only. Stands inventoried after the notice was approved are ignored. The Board's decision text is searched for a nesting condition and the line says what it sets, or that it sets none. See `docs/spikes/controversial-cases.md`.

### Notice concentration in designated areas

When the permit lies inside a protected area, Natura site or compensation area that is at least 10 ha and fits within the loaded surroundings, the evidence list says how much of that area is already under notices: since 2018, in the last 6 months and in the last 90 days (a centre-in-polygon count, so an upper-end figure). Past 25% since 2018 or 5% in six months the line is labelled "Dense approvals". The labels come from one case (Reiu compensation areas, Jan 2024: about 22% since 2018 and 5% in six months at approval, 27% today) and are **not validated**; they never change a tier. Larger areas are listed in the blind spots instead. Areas under 10 ha are left out: one or two plots fill them, so their share says nothing about a pattern (a 1 ha peatland once read 98% and put a 0.4 ha clear-cut at the top of a county list). The compensation-area layer (`eelis:kr_hyvitusala`, 110 areas) is also part of the habitat overlap check.

### Pressure tier

Pressure counts cutting, mining and peat. **Species are never part of pressure**: they are what could be harmed, so they only feed sensitivity.

| Source | Layer |
| --- | --- |
| Forest notices (2018 on) | Metsaregister `teatis` (valid) and `teatis_arhiiv` (archived, 900,000+). A notice is intent, not proof of felling |
| Clearcuts 2011–2016 | `veeveeb:lageraiealad` |
| Mining | `kpo_avalik_ressurss_251` (deposits), `katri:usage_give_mining_action` (state leases) |
| Peat extraction | `etak:e_307_turbavali_a` |

```
filter:     ignore items beyond the radius or older than the look-back window
weight:     points = magnitude × distance weight × age weight × felling weight
            magnitude        = area in ha (cap 50)
            distance weight  = 1 − distance / radius
            age weight       = 0.5 ^ (age / 5 years)     (mining and peat are undated)
            felling weight   = 1 for clear-cutting / regeneration felling, 0.4 for thinning and sanitary felling
            mining           = deposits × 0.3, leases × 0.7 (a registered resource is not an extraction); peat × 1
density:    Σ points / (100 × π × radius² / 3)           (so a wider radius does not inflate it)
per source: 100 × (1 − exp(−density / 0.25))
pressure score = 100 × (1 − Π (1 − per source / 100))   (noisy-or: any source can raise it, none reaches 100 alone)
```

The score is placed against a **baseline** and turned into a tier: **Highest** if busier than 90 % of the baseline, **Above typical** if busier than 60 %, otherwise **Typical**. With no baseline it falls back to fixed cut-offs of 25 and 50.

- **The baseline** is `NATIONAL_BASELINE`: 63 valid felling notices drawn at random (at least 3 km apart), each scored with the same code and leaving itself out. It replaces an earlier baseline of 167 random forest stands. Measured, the two are close (median score 48 against 49 at 3 km and 10 years), so the worry that notices would all look busy against random forest was small in practice; the notice baseline is still the right comparison group.
- The radius (0.5–5 km) and look-back (1–15 years) recalculate instantly; a larger radius may fetch more data first. Notice data starts in 2018, so a 10- or 15-year look-back sees at most about eight years of notices. Clearcuts end in 2016.

### Satellite-aware tiers

- **Pressure** becomes the average of two percentiles: records (above) and the share of forest that is open now. Without a satellite result it stays records-only and the panel says so.
- **Old final-felling notices** (LR, AR, VR, TR; older than 18 months at the image date) count for 30–100 % depending on how much of their polygon is open on the image: still under trees means regrown or never cut. Fresh notices and thinning notices (HR, RR) are not adjusted, because a fresh notice is about to be cut. On Haanja, final-felling notices from 2018–2023 are about 40 % open now and thinning notices 5–10 %, so the signal is real, but only about half of old notices can be told apart because the model cannot see young regrowth.
- **Pending area**: valid final-felling notices whose land still has trees, with the part approved after the image date (cannot be cut yet) and a potential total (open now + pending). On the Haanja test circle this was about 2 % of the forest, so potential pressure was only a couple of points above the present one.
- A scene is only ranked against a baseline of **its own imagery year** (`imageryYear`, 2026 today; other years fall back to records only), because the same ground reads several points differently from one year's imagery to the next (see below).

## Satellite check

**What it does.** **Analyze tree cover** runs a Python job (`pipeline/`) on the latest clear June–August Sentinel-2 image (open AWS Earth Search, no login). It picks the newest of the lowest-cloud candidates, fills any strip beyond an image border from the neighbouring tile of the same pass (same map projection), classifies every 10 m pixel as open (<2 m), young (2–6 m) or mature (≥6 m), and keeps only land that was forest at the Land Board 2020–23 height survey, so fields and bogs are not counted as cleared. It takes 1–3 minutes, almost all of it downloading imagery; results are cached for 30 days.

**What it is.** A gradient-boosted tree classifier (scikit-learn `HistGradientBoosting`, about 2 MB, `pipeline/model/treecover-v3.1.joblib`) on 12 bands, 4 indices and texture, trained on Haanja 2020–2023 against the Land Board nDSM.

| Check | Accuracy |
| --- | --- |
| Held-out blocks, same years | about 86 % |
| Held-out blocks, 2024 | about 81 % |
| Another region (Alutaguse), all years | about 84 % |
| Haanja 2025, an unseen year | about 74 % |

**What it is not.**
- A screening estimate of about ±10 points, and it **runs high in some years**: on 2025 Haanja imagery the model labelled about 46 % of land open against 32 % in the height map, and the same Haanja circle reads 17.5 % open on a 2025 scene and 9.3 % on a 2026 scene. A ranking against a baseline from the same model and year is sturdier than the absolute share.
- **No per-scene calibration.** Rescaling each image with height-map pixels that are certainly tree or certainly open was tried and removed: on held-out data it did not beat raw imagery (new region 80.9 % with it, 83.6 % without), tree-only rescaling fixed Haanja 2025 but dropped the new region to 78.7 %, and dense forest has no certainly-open pixels at all.
- The young-forest class is not learned (recall about 2 %), so the panel shows trees and open only.
- "Open" can be a cut, a meadow or a bog edge. The map shows the state on the image date, not on the permit date.
- A circle whose neighbouring tile uses a different map projection keeps an unclassified strip.
- Checked by eye against 20 patches in one region. It needs a few hundred hand-labelled cuts across years and regions before anyone leans on it.

### Run it locally

```bash
pip install -r pipeline/requirements.txt
python pipeline/server.py --out public/tree-cover      # job server on :8000; `npm run dev` proxies to it
python pipeline/predict_circle.py --id demo --lon 27.138 --lat 57.697   # one circle from the command line
python pipeline/train.py --cache DIR/cache --ref DIR/ref --area haanja  # retrain (needs cached scenes and nDSM PNGs)
```

### Job server API

| Call | Purpose |
| --- | --- |
| `POST /api/tree/jobs` `{id, lon, lat}` | Start a job (or return a cached result). 202 when started, 400 outside Estonia, 429 when the queue or the per-visitor limit is hit |
| `GET /api/tree/jobs/<id>` | `{state: none, running, done or error, percent, label}` |
| `GET /tree-cover/<id>/meta.json`, `notices.json`, `layer_*.png`, `overlay.png` | The finished result |

One job runs at a time. `MAX_QUEUE` (default 6) and `MAX_JOBS_PER_IP_HOUR` (default 6) protect a public endpoint; `CORS_ORIGIN` limits who may call it.

## Baselines: rebuild every summer

The population is **random valid felling notices**, because that is what a permit is compared with. A run takes one to two hours for 100+ circles (`EKO_FAST` mode is set automatically: fewer candidate scenes and no layer images).

```bash
python pipeline/baseline.py --n 140 --workers 5 --work /tmp/base --out baseline_observed.json   # --aggregate-only summarises a run stopped early
npx tsx scripts/buildWeightedBaseline.ts /tmp/base weighted_baseline.json
```

Add `imageryYear` to each, then paste into `src/config/nationalBaseline.ts`:

| From | Into | Used for |
| --- | --- | --- |
| `baseline_observed.json` → `open`, `matureOfCircle` | `OBSERVED_BASELINE` | Ranking the satellite open share and mature forest left |
| `weighted_baseline.json` → `unweightedOnTheSameStands` | `NATIONAL_BASELINE` | Records-only tier (notices against notices) |
| `weighted_baseline.json` → `deciles` | `WEIGHTED_BASELINE` | Tier when notices are re-weighted by what the satellite sees |

Rebuild when the model, the weights, the layers or the imagery year change (every summer for the satellite ones).

**In use now** (63 circles, `imageryYear` 2026): the share of forest that is open at 3 km has a median of about 13 % and a 90th percentile of about 19 %; mature forest is about 37 % of the circle at the median (10th percentile about 25 %); valid final-felling notices still under trees are about 2 % of the forest at the median. With 63 circles the 90th percentile rests on about six points, so more circles would make the tier boundaries steadier. A first attempt used per-scene calibration and was thrown away; its most extreme circles read 80 % open.

## Data sources and terms

| Data | Source | Note |
| --- | --- | --- |
| Felling notices, stands | Metsaregister WFS (`metsaregister:teatis`, `teatis_arhiiv`) | Only approved notices are public; suspended or annulled ones are not. The raw `raadatud_metsateatised` layer needs a login |
| Habitats, bird records | EELIS WFS (bird areas, peatlands, key habitats, Natura habitats, protected areas, limited-management) | Exact sites of the most protected species are hidden |
| Clearcuts 2011–2016, mining, peat | Estonian Environment Agency GeoServer | Registered, not proof of activity |
| Height map (nDSM), 2020–23 | Land Board WMS (EPSG:3301) | Used for training labels and the forest-at-survey mask |
| Satellite imagery | Sentinel-2 L2A from AWS Earth Search | Open, no login |
| Base imagery | Esri World Imagery and Reference labels; Land Board orthophoto tiles | **Confirm the terms in writing before a public launch**: Esri's terms for keyless direct tile use on a public site are unclear, and the Land Board plans to lower the resolution and require a login for its public tier |

The satellite and base-map layers are separate: swapping the base imagery does not change any score.

## Architecture

Diagrams and design choices: [`docs/architecture.md`](docs/architecture.md). The folder map:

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

## Deploy

The live system has five parts on four services. Day-to-day running, health checks, secrets, costs and how to turn it off
are in [`docs/operations.md`](docs/operations.md). This section is for setting a part up again from scratch.

| Part | Host | Set up with |
| --- | --- | --- |
| Map and its files | Vercel | Import the repository; `vercel.json` holds the rewrites (Render also works via `render.yaml`) |
| Database, nightly job, first data | Neon, GitHub Actions | `scripts/deploy.sh` (see `ingest/README.md`, "Putting it online") |
| MCP server | Fly.io `cumulus-mcp` | `mcp/README.md`, "Deploy" |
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
- Tune the look-first rank on a library of about 30 contested notices with sources (20 notices from 3 disputes so far; `ingest/cases/contested.json`).
- Not public, so not covered: exact sites of the most protected species, permanent habitats, military-land buffers.
- Rename the repository, the Vercel project and the live demo address from EKO-Guard to Cumulus.
- A summary of the situation written by an AI model (needs a backend to keep the API key).
