# Scoring

How Cumulus judges a permit: the look-first rank that orders the work list, the two tiers on the permit panel
(pressure and sensitivity), and the baseline they are compared with. The same code (`src/services/`) scores a permit on
the map, in the MCP server and in the nightly job. For a plain-language version see the help page (`/help/`).

**A screening aid, not a legal finding.** The rank orders a work list; it is not a measure of risk. The point values are
untuned first guesses, checked on 153 known notices from 28 disputes (many unconfirmed candidates) and 48 random ones.

## The permit panel

| Part | Meaning |
| --- | --- |
| **Look-first rank** | Points for each reason this notice may deserve an early look (see below). The same number appears in the MCP list |
| **Pressure around** (Typical / Above typical / Highest) | How much cutting and extraction surrounds the permit compared with other felling notices |
| **Sensitivity** (High / Medium / None on record) | What could be harmed: habitat overlap and protected species nearby |
| **Suggested next step** | For example "Read the notice and the Board's reason, then check the site" |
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
| Forest next to homes: 10 to 29 buildings within about 500 m / 30 or more (v6) | 2 / 3 |
| State forest (RMK) clear-felling (v6) | 1 |
| Registered key habitat within 200 m that the permit does not overlap (v6) | 1 |
| Forest used for recreation: RMK site, hiking or health trail within 1 km, or a general-plan recreation area within 300 m (v6) | 1 |
| Clear-felling inside a general-plan green network (v6) | 0.5 |
| Town or village (EHAK dense settlement) or a general-plan settlement area within 1 km (v7) | 1 |
| Valuable landscape of the general plan within 100 m (v7) | 1 |

The formula lives in `src/services/triageRank.ts` and is shared by the map, the MCP (`assess_permit`, `scan_recent_notices`) and the stored scores; the MCP and the stored scores reach it through one shared screen, `src/services/screenNotice.ts`. Version comparison (`npm run calibrate`, 16 Nov 2026, today's data) on the first 40 known contested notices from 5 disputes against the same 48 random ones. Random notices: median 6, 90th percentile 10 (v5: 5 and 9). Because v6 adds points, compare versions at the same share of random notices flagged, and count disputes rather than notices:

| Flag if rank is at least | Random notices flagged | Reiu (3) | Päraküla (19, unconfirmed) | 3-21-2074 (1) | Käo (16) | Ikla (1) | Disputes caught |
| --- | --- | --- | --- | --- | --- | --- | --- |
| v5: 10 | 8% | 3 | 15 | 1 | 0 | 0 | 3 of 5 |
| v6: 11 | 8% | 3 | 15 | 1 | 0 | 0 | 3 of 5 |
| v6: 12 | 4% | 3 | 15 | 1 | 0 | 0 | 3 of 5 |

So v6 keeps the same three disputes at half the false-alarm rate. Ikla rose from 3.5 to 7.5 (homes nearby) but is still below the line; Käo's median moved from 5.5 to 6.5. The map's "next" band moved from 10 to 11 for the same reason (`rankBand` in `src/services/rankFeed.ts`). The Päraküla ranks use today's neighbouring notices and species records, so they are partly hindsight. Earlier check (v5, 9 Nov 2026, 20 known notices): at rank 10 or more, 3 of 20 known cases and 4 of 48 random notices (8%); at 8 or more, 6 of 20 against 12 of 48, no better than chance.

Wider check (16 Nov 2026, v6, 13 disputes, 81 notices; the random sample is drawn again, so its numbers move a little): at rank 11 or more, 4% of random notices are flagged and 6 of 13 disputes are caught (Reiu 15.5, Mõtuse 14.5, 3-21-2074 14, Rubina 13.5, Päraküla 13, Nõlva 12, medians). Just below: Vaadimäe 10 and Oodsipalu 10. Missed: Kohila 8.75, Nursipalu 7.75, Ikla 7.5, Käo 6.5 and Mustjõe 3. Märjamaa forest park (residents and NGOs, 2020; 4 unconfirmed notices) ranks 7 to 9: it gets the homes points, but nothing yet reads the general plan's forest-and-park land use (a candidate signal: `planeeringud:yld_plan_vaartrohe`). Mustjõe is the clearest gap: 21 confirmed notices in a capercaillie hens' breeding area, mostly thinning, and the capercaillie permanent habitats are a closed layer (HTTP 401). Six of the 13 disputes are about capercaillie, so access to that layer would help more than any point value.

Larger check (16 Nov 2026, v6, 28 disputes, 153 notices; 15 disputes added from Riigi Teataja court rulings that name the notices, each linked in `contested.json`): 27 disputes could be scored (the suspended Hullo notice and 5 of 6 Murksi notices are not in the public register). At rank 11 or more, 2 of 48 random notices (4%) are flagged and 8 of 27 disputes are caught by median rank (Reiu, Mõtuse, 3-21-2074, Rubina, Murksi, Päraküla, Nõlva, Ihamaru); counting a dispute as caught when any one of its notices reaches 11, it is 12 of 27. Both new disputes the courts won have a notice at 11.5 (Ihamaru; Valgevälja median 8). The misses repeat the pattern: capercaillie (Taali 3, Häädemeeste 5, Mustjõe 3), the white-tailed eagle (3-22-350, 5) and the nesting season (3-21-1813, 5), all grounds with no public layer.

v7 (16 Nov 2026) adds two signals found by looking at the residents' and landscape disputes the rank missed: a town or village within 1 km (EHAK dense settlement, `planeeringud:ehak_tiheasustus`, or a general-plan settlement area, `yld_plan_tiheasustus`), and a general-plan valuable landscape within 100 m (`yld_plan_vaartmaastik`). Each is near 21% and 14% of disputed notices against 6% of random ones. Same 153 notices and 48 random ones: at rank 11 or more, random notices flagged stay at 2 of 48 (4%) and disputes caught by median rise from 8 to 10 of 27 (case 3-22-44 to 11.5, Vaadimäe to 11); any notice at 11: 15 of 27. Valgevälja and Oodsipalu reach 10, Kohila 9.75, Nursipalu 8.75, Märjamaa 8. Caution: the signals were chosen by studying these misses, so this gain is an upper estimate until new disputes confirm it. The general-plan land-use layer (`yld_plan_maakas`) and the green-space layer (`yld_plan_vaartrohe`, 5 plans) were checked and are too sparse to use.

**Rerun of all three versions on all 27 disputes (7 Dec 2026; supersedes the 4% and 10 / 15 figures above).** The 48 random notices were drawn again from the live register, so the flag line was matched again: the lowest line that flags 3 of 48 random notices (6%) is 9.5 for v5, 10.5 for v6 and 10.5 for v7 (report names v1, v2, v3). Disputes caught by median rank: 8, 9, 10 of 27; counting a dispute as caught when any one notice reaches the line: 10, 15, 17 of 27 (the looser count: a dispute with many notices is more likely to be caught, so the median is the main figure). Each step gains one dispute (v6 Ihamaru, v7 Vaadimäe), both with a single notice, which is within the noise: the 95% interval for 8, 9 and 10 of 27 is about 16-48%, 19-52% and 22-56%. The v6 signals were chosen on the first 5 disputes and the v7 signals on the misses, so v6 and v7 are upper estimates; the random notices also set the line, so 6% is not independent. Why the gain is small: only state forest, settlement and landscape fire clearly more often on disputes than on random notices; homes, green network, key habitat and recreation fire about as often on random ones, and the new points lift random notices by about 1 point against about 2 for disputes. Confidential layers (capercaillie, nesting sites; 12 of the 27 disputes are about them, 5 already caught) would raise the ceiling to 17 of 27, but a layer worth +3 points gives about 12 and +4 about 13. The random notice ids and the three lines are in `ingest/cases/controls-2026-12-07.json`; `calibrate --out <file>` writes per-notice rows with the points per signal.

What that says: the rank finds notices crowded inside a protected area (Reiu). It does not see what the Käo forest challenge was about: habitat of the white-tailed eagle and the three-toed woodpecker, the green network and a conflict with the municipal general plan. No public layer we use shows those, so this is a gap in the data, not something to fix by changing point values. In the first 20-notice check, sixteen were one forest (Käo). In the 153-notice library five disputes make up 80 notices (Mustjõe 21, Päraküla 19, Käo 16, Nursipalu 12, Pärnumaa 12), so a count by notice is dominated by them; count disputes. The cases were found through court rulings and NGO complaints, which favour habitat and green-network disputes, and the v7 signals were chosen after looking at these same cases. This is a first look, not an error rate.

### How the v6 reasons were chosen

Courts rarely ask whether a notice is unusual; they ask whether the Environmental Board weighed a value that was there: a green network (Supreme Court 3-21-979, Päraküla, 2023), a protected species, a Natura site, nesting birds, neighbours (Nursipalu, 2026). Contested notices fall into two groups: conservation groups contesting state forest, and residents defending forest next to their homes. v5 had almost nothing for the second.

Each candidate signal was measured at every contested notice and at 400 random notices approved 2019–2025:

| Signal | Contested notices | Random notices |
| --- | --- | --- |
| 10+ buildings within about 500 m | Ikla 100%, Päraküla 84%, Käo 19% | 23% |
| 30+ buildings within about 500 m | Ikla 100% | 5% |
| State forest (RMK) | Reiu, Ikla, Käo 100% | 19% |
| Key habitat within 200 m | 19–100% | 8% |
| RMK site, hiking or health trail within 1 km | 3-21-2074 | 6% |
| Inside a general-plan green network | Käo 62% | 40% |

The general-plan green network covers 40% of random notices and is missing at Päraküla, where the court found the land entirely inside the county plan's green network (that layer is not public), so it gets half a point and only with clear-felling. "State forest" is read from the register: `metskond` names an RMK region only on state-forest notices. Buildings are counted in a 1 km square around the permit's centre with today's register, so a house built after the notice counts. The full write-up, with sources and leads for eight more disputes, is the scoring research page shared with the team.

### Sensitivity rules (not a score)

- **High** if the permit overlaps a protected habitat layer, **or** a protected bird record lies within 200 m (a typical eagle-zone distance, an approximation). The overlap is checked for every notice, including one opened from a link or by the MCP and the stored scores, which load it on its own (`withHabitatOverlap`).
- **Medium** if a protected bird is recorded within 1 km, or five or more protected species within the radius.
- **None on record** otherwise. This is *not* "safe": exact sites of the most protected species (categories I–II) are hidden from public data.
- **Nesting-peace stands** (Metsaregister matrix, colour from site type and stand age, not from observed nests): red on a tenth or more of the permit raises *None* to *Medium*, never to *High*, because about 1 in 4 notices has it. Red inside a protected area adds nothing (the habitat overlap already counts it). Yellow is shown as a fact only. Stands inventoried after the notice was approved are ignored. The Board's decision text is searched for a nesting condition and the line says what it sets, or that it sets none.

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

### Should recent notices count for more? (tested 18 Nov 2026, not adopted)

Nearby notices already lose half their weight every 5 years. A workshop note asked for stronger weighting of recent
ones. Tested on the calibration sample (27 disputes, 48 random notices), each notice scored as of its approval date,
at the rank threshold where 2 of the 48 random notices are flagged:

| Half-life of nearby notices | Disputes caught |
|---|---|
| 5 years (today; counting rule not recorded, see note below) | 12 / 27 |
| 3 years | 12 / 27 |
| 2 years | 13 / 27 |
| 1 year | 13 / 27 |

Note (7 Dec 2026): the 12 / 27 does not match the v7 figures above (10 of 27 by median, 15 of 27 if any notice reaches 11), and the counting rule used here was not written down. Read the table only as "a shorter half-life moves at most one dispute"; redo it with the rule stated before quoting the numbers.

The pressure score alone separates disputes from random notices more clearly with a short half-life (9 of 27 dispute
medians above the random median at 5 years, 15 of 27 at 1 year), but pressure adds at most 4 points, so the rank gains
one dispute: within the noise of this sample. Not adopted; worth retrying with a larger case set and a rebuilt
baseline (a shorter half-life needs a new national baseline, see below).

Found on the way: age is measured from today, not from the notice's approval date. For new notices the two are the
same; when old disputes are re-scored, later notices count in full. Scoring them as of approval did not change the
result above (12 / 27 either way).

## Baseline (fixed for now)

`NATIONAL_BASELINE` in `src/config/nationalBaseline.ts` holds the pressure score at every tenth percentile for 63
random valid felling notices (built 2026-11-05), for each radius (1, 3, 5 km) and look-back (1, 3, 5, 10, 15 years).
It is fixed until a new sampler exists: the tool that built it ran through the removed satellite code. A records-only
sampler is on the TODO list. Rebuild when the weights or the layers change. With 63 circles the 90th percentile rests on
about six points, so more circles would make the tier boundaries steadier.
