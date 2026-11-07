# Spike: more open data for accumulated impact (roads, tree height, species and age, grid, damage)

Date: 2026-11-07 · Time-boxed research and endpoint check · No app code changed

## Verdict

**Yes, mostly, but add these as context and sensitivity layers first, not as new weights in the pressure score.**

- The manager's "all the data is in VGT" is only partly true for the data we need. The **stand register** (age, species mix, height, development class, inventory date, ownership, drained flag), the **nesting-peace matrix**, **roads** and **damage records** are public, **CC BY 4.0** (Metsaregister) and sit on the **same GeoServer the app already proxies** (`gsavalik.envir.ee`). No new proxy rule is needed for them.
- What is **not** public, and is probably what RMK's software adds: RMK's own **planned works before a notice exists**, **forest-road plans and temporary restrictions**, and internal grids. Those have to come from RMK.
- Roads, age and species do add real signal. But three of our five sources are already dated and weighted, and the tier cut-offs rest on a **63-notice baseline**. Changing the score changes every tier, so the baseline has to be rebuilt first. Showing the new layers as facts and sensitivity modifiers avoids that.
- I could **not confirm what "VGT" or "VPT" is**. See "What I could not confirm".

## How accumulated impact works today (what a new layer plugs into)

| Piece | Where | What it does |
| --- | --- | --- |
| Sources | `src/config/accumulatedImpact.ts` `PRESSURE_SOURCES` | `permit`, `clearcut`, `mining`, `peat`, `species`. Each has a half-life (or none), a colour and a provenance string |
| Fetch | `src/services/pressureLayers.ts` `LAYERS` | One `LayerSpec` per WFS layer (`typeName`, `count` cap, `year`, `areaHa`, `weight`). Items keep only bbox, area, year and weight |
| Score | `computeAccumulatedImpact` | `points = min(area, 50 ha) × weight × (1 − distance/radius) × 0.5^(age/halfLife)`; per-source density → `100 × (1 − exp(−density/scale))`; **noisy-or** over all non-species sources |
| Tier | `pressureTierFor`, `NATIONAL_BASELINE` | Percentile against 63 random valid notices (90th = Highest, 60th = Above typical) |
| Sensitivity | `assessImpact` | **Rules, not a score**: habitat overlap or bird ≤ 200 m = High; bird ≤ 1 km or ≥ 5 species = Medium; one level up if mature forest in the circle is below the 10th percentile (satellite only) |
| Blind spots | `gaps` in `assessImpact` | Already lists "Stand age and key habitats outside the checked layers are not covered" |
| Satellite | `pipeline/` (Python, Fly) | Sentinel-2 classifier; the Land Board **nDSM WMS** (`kaart.maaamet.ee/wms/fotokaart`, layer `nDSM`) is already used for the forest-at-survey mask and training labels |

Two consequences for design:

1. **Anything added to the noisy-or needs a new baseline run** (`pipeline/baseline.py`, `scripts/buildWeightedBaseline.ts`, then `nationalBaseline.ts`). The README says that is 1 to 2 hours per 100+ circles.
2. **Sensitivity is the cheaper place to add signal**, because it is rule-based and does not depend on the baseline.

## Layers

All counts and responses below were checked live on 2026-11-07 from the sandbox, unless marked otherwise.

| # | Layer | Source and access | Licence | Verified | Signal for impact | Effort | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Stand register** (age, main species, height, development class, site type, inventory date, ownership, drained) | Metsaregister WFS `metsaregister:eraldis` (polygons, 1,770,709 stands) + `metsaregister:eraldis_element` (species mix per stand, joined on `eraldis.id = eraldis_id`). `gsavalik.envir.ee/geoserver/ows` | **CC BY 4.0**, fees NONE | Yes: samples fetched, join tested | Mature and old share, species mix (conifer vs broadleaf), age-class distribution, **how old the inventory is**, state vs private ownership | Medium (volume, see below) | **P1** |
| 2 | **Nesting-peace matrix** | `metsaregister:pesitsusrahu_maatriks` (1,765,942 stand polygons with colour `varv`: punane / kollane / valge; protected areas all red) | Same service, CC BY 4.0 | Yes | Direct sensitivity input; plus a season flag against 15 Apr to 15 Jul | Low | **P1** |
| 3 | **Roads** | `etak:e_501_tee_j` (lines: type, width, surface, traffic) and `etak:e_501_tee_a` (areas), Land Board ETAK | Land Board open data (credit required, per its page); WFS metadata not checked | Yes: 3,624 segments in a 13 × 15 km box near Haanja (1,768 "Muu tee", 1,247 "Rada", 596 "Kõrvalmaantee") | Road density and distance to a road: fragmentation and access. **Cannot show new roads**: `muutmisaeg` is edit time (about 80 % read 2024, one bulk edit) | Low to medium | **P1 (as a fact)** |
| 4 | **Damage** | `metsaregister:kahjustused` (433,579 rows, no geometry, joined on `eraldis_id`; fields: species, age, cause code, share, layer). `metsaregister:kuusekooreyrask_mke` (398 bark-beetle expertise polygons nationally). `metsaregister:mke` (4,083 felling-recommendation expertises, valid to 2028) | Same service | Yes. **The cause-code list is not published** (`pohjuse_kood` "10" seen; no `kl_` table for it) | Context: "this area is storm or beetle salvage", not extra pressure. Bark-beetle polygons are few | Medium (decode causes) | P2 |
| 5 | **Tree height, change between surveys** | Land Board nDSM, 1 m, 2020–2023: WMS layer `nDSM` (rendered classes only, EPSG:3301). Per page: nDSM GeoTIFF 1 m and 5 m per map sheet, **national 5 m for 2017–2020 and 2020–2023**; CHM 4 m (from 2019) with national files 2008–2024; scanning cycle about a quarter of Estonia a year | "Free for everyone", credit the origin and date | WMS: yes (capabilities read). **GeoTIFF downloads: not tested**, only read from the page | Cuts and loss between survey cycles **independent of notices and of our model**: a check on the satellite model and a "no trees, no notice" validator | High (raster handling in the Python job) | P2 |
| 6 | **Age-class "grid"** | Not published as a layer. Derive from layer 1: area by age class, or a hex grid of mature-stand share | n/a | n/a | The concentration view planners use: how much of the circle is the same age class, and how much of the mature stock is already cut | Low once layer 1 exists | P2 (comes free with 1) |
| 7 | **Planned roads / restrictions** | Only detailed-plan road reservations are public (`planeeringud:detail_plan_transp`, 1,260 features: municipal plans, not forest roads). RMK's forest-road plans and temporary closures: **no public source found** | n/a | Partly | Low from public data | n/a | **Ask RMK** |
| 8 | **RMK planned works** | RMK's public forestry works map shows planned thinning and clear-cut notifications by stand for the current year, mature stands, and age colouring. **No WFS or API found** | Not stated | Page read only | Plans exist **before** the notice; this is the earliest signal | Depends on RMK | **Ask RMK** |
| 9 | Other cheap context | `etak`/`kitsendused:metsakas_kpois_RANNA_VOI_KALDA_*` (shore zones), `KORDUV_ULEUJUTUSALA` (recurrent flood), `eelis:pk_objekt_metsas` (heritage objects in forest), `mr_portaal:raiealade_analyys` (161,226 felling-area polygons with start and end time; looks like the portal's own cutting analysis, not compared with `teatis` yet) | CC BY / open, unverified per layer | Capabilities and one sample only | Water, soil and heritage checks; `raiealade_analyys` may be a better or fuller notice source | Low each | P3 |

Not public: `metsaregister:raadatud_metsateatised` (deforestation notices) returned **HTTP 401**.

### Measured volume (matters for the front end)

- Near Haanja the register is dense: **1,001 stands in about 8 km²**. A 5 km radius box could hold 10,000+ stands.
- 3,000 stands with 8 properties and geometry: **about 1.7 MB, 1.3 to 1.8 s** per request.
- That is fine in the Python job (it already calls the WFS) and heavy for the browser. **Compute stand statistics in the job and return a small summary**, or cap the front end to the 3 km box. Not tested beyond 3,000 stands per request.
- The roads layer reports 5,000 matched in a hits query, which looks like a server cap. A dense 5 km box may be partial; the app's existing `truncated` handling covers this.

## How each layer plugs in

| Layer | Plug-in point | Change to the score? |
| --- | --- | --- |
| Nesting-peace | **Sensitivity rule**: share of the permit polygon in red or yellow raises Medium or High. Add a **season fact**: notice validity overlapping 15 Apr to 15 Jul. Add to `gaps` that the colour comes from site type × stand age | None to pressure. Sensitivity rules change, so re-check the Haanja example |
| Stand register | New **context facts** in `assessImpact`: mature share (age advanced to today), conifer share, age-class histogram, share inventoried before 2017, state vs private ownership of nearby cuts. Replace the satellite-only "little mature forest" bump with a **register-based mature share** when no satellite result exists | None at first. Later: mature share can feed the existing 10th-percentile sensitivity bump (needs a baseline of its own) |
| Roads | New **fact**: road density (km/km²) and distance to the nearest road. Not a noisy-or source until a baseline exists | None at first |
| Damage | Fact: "X % of surrounding stands carry damage records; Y expertise areas nearby". Use it to **explain**, not to discount, salvage cutting | None |
| nDSM change | **Validation**, then a replacement for the notice-less open-land signal | Not in this phase |
| Planned works / road plans | New `permit`-like source with a "planned" flag, once RMK shares them | Needs a baseline rebuild |

Age must be advanced: **current age = `keskm_vanus` + (this year − year of `invent_kp`)**. The register stores age at inventory.

## Recommended plan

**Build first (1 to 2 days, no baseline change)**

1. **Nesting-peace** layer and season flag. Smallest, and it speaks to a concern the interview raised.
2. **Stand register facts** via the Python job: mature share, species, age-class histogram, inventory staleness, ownership. This also gives the "age grid" view.
3. **Road density** as one line in the evidence list.

**Next (about a week)**

4. Decode damage cause codes (ask Keskkonnaagentuur or the register owner) and add the damage fact.
5. nDSM 2017–2020 vs 2020–2023: download a test map sheet, check the size and the licence text, and compare cuts with notices and with the satellite model.
6. Rebuild the baseline with any layer that should enter the noisy-or (roads first).

**Needs RMK**

7. Planned works before notice, forest-road plans, temporary restrictions, and what the age grid in their software is.

## What is easy to forget when planning from inventory data, and which layer helps

| Easy to forget | Why it hurts | Layer that can flag it |
| --- | --- | --- |
| **Cuts add up across permits and owners**: each notice looks small, the neighbourhood does not | Permit-by-permit review never sums the area | Already our pressure score; add state vs private split (layer 1) and nDSM change (5) |
| **Stale inventory**: in a 3,000-stand sample near Haanja **29 % of stands were last inventoried in 2016 or earlier** (30 % by area). A sample, not a national figure | Age, "mature" status and the nesting colour all depend on age; a stand can be much older, or have become habitat, since | `invent_kp` (layer 1) |
| **Nesting season**: peak 15 Apr to 15 Jul. Red stands and protected areas halt felling unless nesting is ruled out; yellow stands need a checklist | Notices can be valid across the season | Nesting-peace (2) plus notice dates |
| **Roads and landings**: new tracks fragment a stand and open edges, and are not in the notice | The notice covers the felling area, not the access | ETAK roads (3) for density; RMK plans for new roads |
| **Edge effects and regeneration next door**: a "small" cut next to a fresh cut is one large opening | Adjacent openings behave as one | Age-class grid (6), nDSM change (5) |
| **Key habitats not yet registered** | The register shows only what was found and recorded | Cannot be fixed with data; keep it in the blind spots |
| **Water and soil**: drained stands, shore zones, recurrent floods, soft ground and thaw | Rutting, runoff, loss of buffer | `kuivendatud` flag (1), shore and flood layers (9) |
| **Salvage cutting reads as ordinary cutting** | Context changes how a cut should be read, not whether it counts | Damage (4) |

## Open questions for RMK

1. What exactly are "VGT" and "VPT" (full names, owner, whether they hold anything beyond the Metsaregister extract)?
2. Can RMK share **planned works for the next 1 to 2 years** by stand, as a file or service? The public works map has none.
3. Can RMK share **forest-road plans and temporary restrictions**? A "forest roads application" analysis appears in public procurement documents (title only; not read).
4. What is the **age grid and concentration analysis** in practice: grid size, age classes, the concentration rule?
5. How does RMK treat **inventory age** (re-measure vs model forward), and who owns the "kept under 5" and "under 10 years" figures from the interview (the nature reserve office)? I could not map "RKI under 5", "under 10 years" or "can exceed 7 ha" to any published rule and did not guess. The closest public rule is the nesting-peace matrix (below).
6. Is there a legal limit on clearcut size or on adjacent clearcuts that the tool should check? I found no confirmed text.

## What I could not confirm

- **VGT and VPT:** three searches and two documents (an OIXIO case study and a thesis naming **RITA**, RMK's inventory program) did not mention them. RMK is documented as using RITA, OIXIO's "Forester's desktop" and Power BI reports. The names may be transcription errors in the interview notes.
- **The 7 ha rule and the "RKI under 5 / under 10 years" figures:** not found.
- **Land Board GeoTIFF downloads, sizes and the open-data terms text:** read from the product page only; nothing downloaded.
- **"Changes in forest heights" web map:** found by search; the fetch was blocked by the sandbox allowlist. I do not know whether it is served as WMS or WFS.
- **Keskkonnaamet nesting-peace page:** blocked. The 2026 control guideline PDF was read instead. The guideline describes red (above 6 pairs per ha) and yellow, but the data also contains `valge` (white), which the guideline does not explain.
- **Development class codes** (`arengukl_kood`: Y, K, V, L, N, S, A seen) and damage cause codes: not decoded.
- **Licence of the ETAK road layer** on the WFS itself.
- A guessed Land Board URL (`teenus.maaamet.ee/ows/wms-metsa`) returned a MapServer error page; it is not a known service.

## Sources

- [Metsaregister public WFS capabilities (licence CC BY 4.0, fees NONE)](https://gsavalik.envir.ee/geoserver/metsaregister/ows?service=WFS&request=GetCapabilities)
- [National GeoServer WFS capabilities (ETAK roads, plans, restrictions, EELIS)](https://gsavalik.envir.ee/geoserver/ows?service=WFS&request=GetCapabilities)
- [Land Board fotokaart WMS capabilities (nDSM layer, 1 m, 2020–2023)](https://kaart.maaamet.ee/wms/fotokaart?service=WMS&version=1.1.1&request=GetCapabilities)
- [Land Board: download elevation data (nDSM, CHM, DSM, point clouds, terms)](https://geoportaal.maaruum.ee/eng/spatial-data/elevation-data/download-elevation-data-p664.html)
- [Land Board: overview of changes in forest heights web map (found in search, not fetched)](https://geoportaal.maaruum.ee/eng/web-maps/changes-in-forest-heights/overview-of-changes-in-forest-heights-web-map-p994.html)
- [Third-party summary of the Land Board geoportal (licence, formats)](https://atlas.co/data-portals/estonian-land-board-geoportal/)
- [RMK forestry works map (layers shown, what is not shown)](https://www.rmk.ee/forestry-works-map)
- [OIXIO: the story of RMK's digitalisation (systems named)](https://oixio.eu/customer-success-stories/taking-care-of-the-digitalisation-of-forestry-the-story-of-rmk/)
- [Thesis naming RITA, RMK's inventory program](https://dspace.emu.ee/bitstreams/2ea69448-b6d8-4d0c-9581-1fb6f98aeac6/download)
- [Keskkonnaamet 2026 nesting-peace control guideline (matrix colours, 15 Apr to 15 Jul)](https://www.keskkonnaamet.ee/sites/default/files/documents/2026-03/2026%20%20Pesitsusrahu%20kontrolli%20juhis.pdf)
- Seen in search, not read: [RMK forest roads applications, to-be analysis (technical description)](https://adr-docs.karlerss.com/FbTu3qkTJJa4oTL0NUdyKoYzoM3jh0xE/Metsateede%20rakenduste%20to-be%20anal%C3%BC%C3%BCsi%20tehniline%20kirjeldus.pdf)
