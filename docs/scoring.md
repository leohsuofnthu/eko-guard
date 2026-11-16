# Scoring

How Cumulus judges a permit: the look-first rank that orders the work list, the two tiers on the permit panel
(pressure and sensitivity), and the baselines they are compared with. The same code (`src/services/`) scores a permit on
the map, in the MCP server and in the nightly job. For a plain-language version see the help page (`/help/`).

**A screening aid, not a legal finding.** The rank orders a work list; it is not a measure of risk. The point values are
untuned first guesses, checked on 20 contested notices from 3 disputes and 48 random ones.

## The permit panel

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
- **Nesting-peace stands** (Metsaregister matrix, colour from site type and stand age, not from observed nests): red on a tenth or more of the permit raises *None* to *Medium*, never to *High*, because about 1 in 4 notices has it. Red inside a protected area adds nothing (the habitat overlap already counts it). Yellow is shown as a fact only. Stands inventoried after the notice was approved are ignored. The Board's decision text is searched for a nesting condition and the line says what it sets, or that it sets none. See `spikes/controversial-cases.md`.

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

## Baselines (rebuild every summer)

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
