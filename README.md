# Cumulus

**What gathers around every forest felling permit in Estonia: nearby cutting, mining, peat, protected species and what the satellite sees now.**

*Formerly EKO-Guard. The live demo and GitHub addresses below still use the old name until they are moved.*

[Live demo](https://eko-guard-live.vercel.app) · [GitHub](https://github.com/leohsuofnthu/eko-guard)

Design: "Spruce & Fog" palette and tokens in `src/index.css`, brand pieces in `src/components/brand/` (mark, animated intro), motion switches off for visitors who prefer reduced motion. Saved settings keep their old browser-storage keys (`eko-guard-*`) so nobody loses them.

## What you do

1. Open the site — Estonia loads live permits and nature layers.
2. Pick an area and a time window in the left bar.
3. Tap an alert or a permit polygon — the map frames the surroundings and a **popup opens on the polygon**.
4. Read the popup: two separate tiers, a suggested next step, the evidence, and what the screen cannot see. The dashed ring is the radius; dots are nearby clearcuts (red), mining (grey), peat (purple) and protected species (green).

Left = area and filters · Centre = map · Right = alert list.

## What the popup tells you

| Part | Meaning |
| --- | --- |
| **Pressure around** (Typical / Above typical / Highest) | How much cutting and extraction surrounds the permit compared with Estonian forest |
| **Sensitivity** (High / Medium / None on record) | What could be harmed: habitat overlap and protected species nearby |
| **Suggested next step** | e.g. "Read the notice and the Board's reason, then check the site" |
| **Evidence** | Raw facts with counts and nearest distance; hover a line for its source and limits |
| **What this screen cannot see** | Known blind spots, always shown |
| **Days left to challenge** | From the approval date |

The two tiers are never added together: a quiet landscape with a nest next to it and a heavily cut landscape with nothing recorded are different situations.

### Sensitivity rules (not a score)

- **High** if the permit overlaps a protected habitat layer, **or** a protected bird record lies within 200 m (a typical eagle-zone distance).
- **Medium** if a protected bird is recorded within 1 km, or five or more protected species within the radius.
- **None on record** otherwise. This is *not* "safe": exact sites of the most protected species (categories I–II) are hidden from public data.

### Pressure tier (relative to Estonian forest)

Pressure counts cutting, mining and peat. **Species are never part of pressure**: they are what could be harmed, so they only feed sensitivity.

| Source | Layer |
| --- | --- |
| Forest notices (2018 on) | Metsaregister `teatis` (valid) and `teatis_arhiiv` (archived, 800,000+ notices). A notice is intent, not proof of felling |
| Clearcuts 2011–2016 | `veeveeb:lageraiealad` |
| Mining | `kpo_avalik_ressurss_251`, `katri:usage_give_mining_action` |
| Peat extraction | `etak:e_307_turbavali_a` |

```
filter:   ignore items beyond the radius or older than the look-back window
weight:   points = magnitude × distance weight × age weight × felling weight
          magnitude        = area in ha (cap 50)
          distance weight  = 1 − distance / radius
          age weight       = 0.5 ^ (age / 5 years)     (mining and peat are undated)
          felling weight   = 1 for clear-cutting / regeneration felling, 0.4 for thinning and sanitary felling
density:  Σ points / (100 × π × radius² / 3)           (so a wider radius does not inflate it)
per source: 100 × (1 − exp(−density / 0.25))
pressure score = 100 × (1 − Π (1 − per source / 100))
```

The score is then placed against a **national baseline**: the same score computed for random forest stands across Estonia (`src/config/nationalBaseline.ts`). The tier is **Highest** if busier than 90% of sampled stands, **Above typical** above 60%, otherwise **Typical**. "Typical" is not "little": most Estonian forest has a lot of cutting nearby, and the evidence line shows the notice area as a share of the circle (an upper-end figure, since notices can overlap). The popup shows the percentile ("busier than 82% of Estonian forest"). Without a baseline it falls back to fixed cut-offs.

The radius (0.5–5 km) and look-back (1–15 years) are adjustable in the popup and recalculate instantly; a larger radius may fetch more data first.

To regenerate the baseline after changing the scoring or layers, sample random stands and score them with `computeAccumulatedImpact` at radii 1, 3 and 5 km and windows 1, 3, 5, 10 and 15 years, then store the deciles.

### Caveats

- **A screening aid, not a legal finding.** Scales, half-lives, felling weights and tier cut-offs are uncalibrated heuristics (`src/config/accumulatedImpact.ts`). Only the 200 m bird distance has a source, and it is an approximation.
- Registered mineral deposits are not the same as active extraction.
- Notice layers are capped per request (the popup says when partial). Suspended or annulled notices are not in public data. Stand age and key habitats beyond the checked layers are not yet covered.
- No published validation exists for scores like this. The sensible next step is to back-test against cases your team knows were contested.

Code: scoring and tiers in `src/services/accumulatedImpact.ts`, layer fetching in `src/services/pressureLayers.ts`, popup in `src/components/map/ImpactDetail.tsx` and `FocusImpactLayer.tsx`.

## Tree cover (satellite)

Click **Analyze tree cover** in a permit popup. A small Python job reads the latest clear June–August Sentinel-2 image (open AWS Earth Search, no login), rescales it with Land Board height-map pixels that are certainly tree or certainly open, and classifies each 10 m pixel as open (<2 m), young (2–6 m) or mature (≥6 m). The popup shows the share of forest within the radius that has no trees now, with the image date. Takes 1–3 minutes (almost all of it downloading imagery); results are cached for 30 days.

**What it is.** A gradient-boosted tree classifier (scikit-learn `HistGradientBoosting`, about 2 MB, `pipeline/model/treecover-v3.joblib`) on 12 bands, 4 indices and texture, trained on Haanja 2020–2023 against the Land Board nDSM. Held-out blocks: about 86 % accuracy; a different region (Alutaguse): about 81 %; the 2025 imagery: about 74 %. Treat it as a screening estimate of about ±10 points.

**What it is not.** The young-forest class is not learned (recall about 2 %), so the popup shows trees and open only. "Open" can be a cut, a meadow or a bog edge. The map shows the state on the image date, not on the permit date. Circles on a tile edge have unclassified strips (no tile mosaicking yet). Only checked against 20 hand-inspected patches in one region.

```bash
pip install -r pipeline/requirements.txt
python pipeline/server.py --out public/tree-cover      # job server on :8000; `npm run dev` proxies to it
python pipeline/predict_circle.py --id demo --lon 27.138 --lat 57.697   # or run one circle from the command line
python pipeline/train.py --cache DIR/cache --ref DIR/ref --area haanja  # retrain (needs cached scenes + nDSM PNGs)
```

**How it changes the tiers (once the satellite baselines below are filled in).**
- *Pressure* = the average of two percentiles against sampled Estonian forest: what has been approved around the permit (notices, clearcuts, mining, peat) and how much of the forest is open now. Without a satellite check it stays notices-only and says so.
- Old final-felling notices (LR, AR, VR, TR; older than 18 months at the image date) count for 30–100 % depending on how much of their polygon is open on the image: still under trees means regrown or never cut. Fresh notices and thinning notices (HR, RR) are not adjusted, because a fresh notice is about to be cut. On Haanja, final-felling notices from 2018–2023 are about 40 % open now and thinning notices about 5–10 %, so the signal is real but only half of old notices can be told apart (the model cannot see young regrowth).
- *Sensitivity* goes up one level when little mature forest is left in the circle (fewer than the 10th percentile of sampled circles).
- The popup lists "pending" area: valid final-felling notices whose land still has trees, with the part approved after the image date (cannot be cut yet) and the potential total (open now + pending).
- Mining and peat keep their own sub-scores and are listed with their share of the circle. Their weights are unchanged; changing them means rebuilding the 167-stand notice baseline.

**Rebuilding the baselines** (after changing the model, the weights or the imagery year; about 1.5 h for 90 circles):

```bash
python pipeline/baseline.py --n 90 --workers 3 --work /tmp/base --out baseline_observed.json
npx tsx scripts/buildWeightedBaseline.ts /tmp/base weighted_baseline.json
```

Paste `open` and `matureOfCircle` from `baseline_observed.json` into `OBSERVED_BASELINE` and `deciles` from `weighted_baseline.json` into `WEIGHTED_BASELINE` (`src/config/nationalBaseline.ts`). While those are `null` the popup falls back to notices-only tiers.

**Cheap deployment.** The front end stays on Vercel. The job server runs from `pipeline/Dockerfile` on Fly.io (`fly.toml`: 2 GB machine that stops when idle, results on a small volume; roughly $0–5 a month). The queue is capped and each visitor gets 6 new analyses an hour (`MAX_QUEUE`, `MAX_JOBS_PER_IP_HOUR`). Then set `VITE_TREECOVER_API` to the Fly URL in Vercel. Without that variable the button is hidden in production. Not yet build-tested in Docker.

```bash
fly launch --no-deploy --copy-config && fly volumes create treecover_data --size 1 && fly deploy
```

Code: `pipeline/` (worker, trainer, server), `src/services/treeCover.ts`, `src/components/map/TreeCoverPanel.tsx`.

## Deploy your copy

1. [vercel.com/new](https://vercel.com/new) → import `leohsuofnthu/eko-guard`
2. Deploy (no keys) · rewrites already in `vercel.json`
3. Optional tree cover: deploy `pipeline/` (see above) and set `VITE_TREECOVER_API`.

Also: Render via `render.yaml`.

<details>
<summary>Local / stack</summary>

```bash
npm install && npm run dev   # http://127.0.0.1:5173
```

Vite · React · TS · Tailwind · Leaflet · Turf · static `dist/`. `/api/*` proxies the Estonian GeoServer (CORS).
</details>
