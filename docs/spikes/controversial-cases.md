# Controversial cases vs. our accumulated-impact alert

Spike 2, 2026-11-07. Research and analysis only; no app code was changed.

## Verdict

- **The pressure tier does not separate controversial places from ordinary ones.** Across 12 real notices at 5 controversy sites, the notice-pressure score came out "Typical" (0th to 59th percentile) for every notice when replayed as of its approval date. One reached the 94th percentile when scored with today's data.
- **Sensitivity flagged 11 of 12 notices (8 High, 3 Medium, 1 None), but that is mostly the nesting-peace rule I added today, and it is miscalibrated.** On 70 random valid notices the same rule gives High for 34 % and Medium or High for 91 %. It cannot tell a contested place from a typical one.
- **Nothing here is calibration.** No contested notice number could be found in public sources for any case, so "flagged" means "the tool's output at that place", not "at the contested notice". Ten cases were documented, five could be placed on the map, 12 representative notices were scored.
- **What would have helped most (see Proposals):** (1) show how much of the surrounding designated area is already under notices (Reiu: 30 % since 2018, 8 % in 3 months, tier "Typical"), (2) read the Board's own nesting conditions from the decision text instead of assuming a season, (3) stop double counting protected areas and make red-without-protection a Medium at most.

## Cases

"Placed" = I could tie it to coordinates or a named place polygon from public data. "Scored" = I ran the app's own scoring code on real notices there. No case has a public notice number for the contested notice.

| # | Case | Year | Contested | Outcome | Placed? | Scored? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Reiu / Rail Baltica capercaillie compensation areas, Lõuna-Pärnumaa | Jan 2024 | Cutting on planned compensation areas and buffers (RMK, 1,183 ha of permits; 86 permits approved in Jan 2024, 31 by robot); areas were missing from EELIS | RMK cut 282 ha, 62 ha on compensation areas, 17 ha of best habitat; 443 ha extra protected forest required; National Audit Office found precaution and information-flow failures | Yes: EELIS "Reiu hüvitusala" HLA0000029, 450 ha | Yes (3 notices approved 2024-01-04 inside it) |
| 2 | Ikla–Häädemeeste dune pine forest, Pärnu County | Dec 2020 | RMK clearcuts in old coastal pine; residents not consulted | Tallinn Administrative Court suspended all RMK notices issued in November 2020 (about 40); 6 of 25 ha already cut | Area only (corridor) | Yes (3 Nov 2020 notices in the corridor; cannot confirm they are among the 40) |
| 3 | RMK thinning in capercaillie habitat, Supreme Court 3-20-605 | Dec 2020 | Effect on capercaillie not assessed, alone or cumulatively | Supreme Court suspended the notices; conservation interest outweighed state income; the same Court said thinning can conflict with species protection | No (place not stated; an Eesti Metsa Abiks page title mentions 95 ha) | No |
| 4 | Sõmerpalu / Nursipalu training area, Võru County | 2024 notices, ruling 1 Jun 2026 | Clearcuts in the strip between village and training area; no real consultation of residents | Supreme Court annulled the 2024 notices | Village polygon only | Yes (2 RMK clearcut notices in the village, May 2024; not confirmed to be the annulled ones) |
| 5 | Telise, Noarootsi (private forest) | May 2021 | Logging during nesting season | Tallinn Circuit Court halted the logging until end of July; Board then stopped other fellings after citizen reports | Village polygon only | Yes (2 notices approved 2021-04-08 in the village) |
| 6 | Anija, Elva–Pikasilla, Põltsamaa | 2025 | Felling in nesting season; 17 reports | No felling stopped; no nest evidence found | Parish or road level | No |
| 7 | Keskkonnaamet nesting-season checks | 2026 | 3,660 parcels checked, 146 complaints | 17 fellings stopped (35 in 2025), 8 in bird-rich forests, 2 in protected areas, 20 misdemeanour proceedings | No sites named | No |
| 8 | Voore Mets / Lemeks Põlva halt order | 2021 permits | Halt order for nesting birds | Supreme Court dismissed the companies' appeals (Jan 2026) after an ECJ ruling that EU law allows such a halt | No | No |
| 9 | Haanja Nature Park, Natura 2000 clearcut and erosion | 2022 to 2026 | Permits in Natura sites issued without Habitats Directive Art. 6(3) screening | Case about permits in general: Administrative Court dismissed the claim on 26 Jun 2026, appeal filed; the NGO page gives a site photo at 57.740076, 27.077508 | Yes (that coordinate) | Yes (2 notices within about 1 km) |
| 10 | Natura forest habitat logging suspension | Feb 2022 | 42,358 ha of habitat types suspended up to 28 months (12,685 ha private) | Policy decision after EU infringement procedure | No | No |

## Method and what limits it

- I ran the project's own scoring code (`computeAccumulatedImpact`, `assessImpact`, the new context layers) in Node against the live public WFS layers. Scripts and raw results are in `scratchpad/spike2/` (`harness.ts`, `cases.json`, `results.json`, `results_today.json`, `random_results.json`). Not the full app.
- **As-of replay:** notices approved after the focus notice and species records from later years were dropped, and "now" was set to the approval date. The national baseline is still today's (63 notices), so as-of scores sit low against it. The "today" run shows the other bound.
- **The nesting matrix and the stand register are today's snapshot.** For a stand cut years ago, the colour describes the regrowth. Example: Ikla 50000443307 is "valge" because the stand was re-inventoried in 2025-09 as a clearing. Colours for past cases are therefore unreliable; colours for live notices are fine.
- Hindsight on designations: "Reiu metsise püsielupaik" is attached to the stands today. In January 2024 the audit says the information was not in EELIS, so the app would have been as blind as the Board.
- Sample sizes: 12 case notices, 70 random notices (95 % interval about plus or minus 11 points).

## Per-case notes

**1. Reiu (3 notices, 2024-01-04, 2.4 to 4.2 ha clearcuts)**
- Pressure 15th to 18th percentile as-of (30th to 37th today): "Typical". Sensitivity High, but only through the new nesting rule (100 % red) because the stands are tagged "Reiu metsise püsielupaik". The existing habitat-overlap rule does not fire: `eelis:kr_hyvitusala` is not one of our habitat layers.
- Inside the 450 ha compensation polygon there are 24 notices from Dec 2023 to Feb 2024 (36 ha, 22 ha final felling = 8 % of the polygon in three months) and 143 notices since 2018 (137 ha = 30 % of the polygon). None of that shows up in a 3 km circle ranked against Estonian notices.
- Notice 50000678441 sits in an 87-year-old pine stand (`arengukl_kood` K, inventoried 2017). The other two now show development class A (inventoried after cutting, Feb and Mar 2024).
- Thinning (HR) was 12 of the 33 notices approved Dec 2023 to Feb 2024 in the compensation area's bounding box (17 were clearcuts); our weight for thinning is 0.4.

**2. Ikla–Häädemeeste (Nov 2020)**
- 50000436647 (5.72 ha AR, 108-year pine, red, not protected): High through red. This is the "old coastal pine" the residents argued about, so the direction is right, but it works only because red encodes old pine on that site type.
- 50000443307 (LR): Medium from 5 species records within 3 km. The stand now reads "valge" after cutting.
- 50000423064 (LR, no district tag): None, pressure 59th as-of but 94th today. Only the high-pressure reading would have drawn a look.
- 37 notices in the corridor in Nov 2020, only 4 tagged with a forest district. I could not reconcile that with "about 40 RMK notices", so I do not claim these are the suspended ones.

**4. Sõmerpalu (May 2024, 2 notices)**
- Medium and High (yellow 100 %, red 100 % plus 5 species). Mining deposits cover 100 % of the circle, so the mining sub-score is 10 to 12.
- The court's reasons were community consultation and buffer function of state forest. Nothing in the data describes that, so the tool cannot see this kind of controversy. It must stay a blind spot.
- One notice's decision text names osprey (kalakotkas) and sets felling outside the nesting period. Public species records show osprey nowhere in our facts.

**5. Telise (Apr 2021, private, 2 notices)**
- Medium (39 % yellow) and High (92 % red, 100 % inside a shore restriction zone). The decision texts contain no nesting condition at all. That is the actual gap the court acted on.
- Pressure 23rd to 25th percentile as-of; 82nd to 85th today.

**9. Haanja (2 notices)**
- High both times and rightly so: inside Haanja nature park, Natura sites, and one has a protected bird within 200 m. The Natura case is about permit practice in general, so this tests nothing about a specific contested notice.

**Cases 3, 6, 7, 8, 10** are about nesting law, court procedure and policy. They are not placeable, so they inform wording and rule design only.

## What the new rules do on ordinary notices

70 random valid notices (of 153,192 in the layer), nesting matrix at each notice polygon:

| Measure | Share |
| --- | --- |
| Red 10 % or more of the notice (shipped rule: High) | 24 of 70 = 34 % |
| Red below 10 % or yellow 10 % or more (shipped rule: Medium) | 40 of 70 = 57 % |
| Any red or yellow 2 % or more | 64 of 70 = 91 % |
| Red 10 % or more and not inside a protected area | 18 of 70 = 26 % |
| Inside a protected area (stands tagged with `kaitseala`) | 6 of 70 = 9 % |
| Shore or water protection zone 2 % or more | about 11 and 8 of 70 |

The matrix is nearly binary per polygon (red shares are almost all 0 or 1), so thresholds do nothing. Keskkonnaamet's own practice is that red zones allow stopping work without finding nests, while yellow needs concrete nest evidence. So yellow should not raise sensitivity.

## Proposals, ranked

### (a) No new baseline needed

1. **Make the nesting rule useful.** Evidence: random sample, Haanja and Reiu double counting.
   - Red inside a protected area: no extra sensitivity, only the existing overlap rule (already done in wording, not in tiers).
   - Red outside a protected area: Medium at most, never High, until the stand register adds age.
   - Yellow: fact only, no tier change.
   - Say how common it is: "red in about 1 of 4 notices".
2. **Use the Board's decision text for the nesting flag.** Evidence: the 2024 notices carry species-specific conditions (osprey, hazel grouse, "fell 1 Sept to 14 Mar") and the 2020 to 2021 Ikla and Telise notices have none. The 2-year validity makes my "Nesting season" fact fire on every notice, so drop it. Replace with one line from `otsuse_pojendus`: the condition and species if present, or "no nesting condition in the decision" when the notice is valid across 15 Apr to 15 Jul. The app already fetches this text.
3. **Designation concentration fact.** Evidence: Reiu (30 % of the polygon under notices since 2018, 8 % in three months, shown as "Typical"). For protected areas, compensation areas and Natura habitats overlapping the permit, show area under notices since 2018 and in the last 6 months as a share of that polygon.
4. **Add `eelis:kr_hyvitusala` to the habitat overlap check.** Evidence: Reiu. Public and available now (110 polygons); it is the layer the audit asked for.
5. **Mark stale colours.** If `invent_kp` is later than the notice approval date, say "colour reflects a later inventory" and do not apply the rule (Ikla, Reiu).
6. **Wording when pressure is Typical but concentration is high:** "Typical for Estonian notices. Notices are already dense here; see the share of the protected area covered."

### (b) Needs a baseline rebuild

7. Rate pressure per area and per designation, not only against other notices. Today's baseline is built from notices, so it scores a concentrated cut inside a small habitat as typical (Reiu 15th to 37th percentile). Add a percentile for "share of nearby designated area under notices".
8. Thinning weight 0.4: test 1.0 inside capercaillie, hazel grouse and other species habitats. Evidence: Reiu (12 of 33 notices were thinning); the Supreme Court said thinning can conflict with species protection (case 3). Needs a baseline rebuild; no evidence yet for the new value.
9. Keep half-lives and the 10-year window as they are. These cases do not test them.

### (c) Only RMK, Keskkonnaamet or the register owner can supply

10. Capercaillie permanent habitats and leks (`piiratud:kr_pysielupaik`, `piiratud:metsisemang` return HTTP 401), nest sites, and compensation areas before they are adopted. The Reiu failure was a data flow failure before it was a scoring failure.
11. Notice numbers for the 17 (2026) and 35 (2025) stopped fellings, the notices in the court cases, and annulled or suspended notices. Without these there is no test set.
12. RMK planned works and community consultation records (Nursipalu).

### Must stay a blind spot

Nest sites, whether residents were consulted, legal merits, and fellings stopped or annulled after approval. Say so in "What this screen cannot see".

## Validation plan

1. Get at least 30 cases with notice numbers: Keskkonnaamet's stop lists, the court rulings (Riigi Teataja, case 3-20-605 and the Tallinn Administrative Court order of 2 Dec 2020), Eesti Metsa Abiks complaint lists.
2. Snapshot the stand register, nesting matrix and notice layers weekly so past cases can be replayed with the data of the day. Today's snapshots are wrong for anything already cut.
3. Reuse `scratchpad/spike2/harness.ts` (bundles the app's scoring code, fetches live layers, prints tier and reasons). Move it into the repo as a script when the cases are ready.
4. Targets to agree before tuning: High sensitivity on at most about 10 to 15 % of random notices; recall on confirmed contested notices reported separately from that rate; report both every time a rule changes.
5. Rebuild the baseline from as-of snapshots before comparing percentiles.

## Sources

- [National Audit Office audit PDF (Reiu, compensation areas, 86 permits, 31 by robot)](https://www.riigikontroll.ee/sites/default/files/documents/2025-11/19707_RKTR_6595_2-1.4_2341_003-2.pdf)
- [ERR: Riigikontroll, valuable forest lost through Keskkonnaamet disorder](https://www.err.ee/1609633178/riigikontroll-keskkonnaameti-korralageduse-tottu-havis-vaartuslik-mets)
- [ERR: Supreme Court annulled RMK permits at Nursipalu](https://www.err.ee/1610043232/riigikohus-tuhistas-mtu-meie-nursipalu-taotlusel-rmk-raieload)
- [Pärnu Postimees: court stopped coastal forest felling (Ikla–Häädemeeste)](https://parnu.postimees.ee/7124536/kohus-peatas-kogukonna-vastuseisu-tottu-rannikumetsa-raie)
- [Metsamajandusuudised: 40 RMK Häädemeeste–Ikla permits suspended (fetch blocked; headline from search result only)](https://www.metsamajandusuudised.ee/uudised/2020/12/18/tallinna-halduskogus-peatas-40-rmk-haademeeste-ikla-piirkonna-raieload)
- [Koda: Supreme Court on capercaillie felling, 3-20-605](https://k6k.ee/uudised/riigikohus-metsise-asurkonda-kahjustada-voivatest-raietest-looduskaitselised-avalikud-huvid-kaaluvad-ules-riigi-huvi-metsast-tulu-teenida)
- [Eesti Metsa Abiks: court appeal on RMK fellings in 95 ha capercaillie habitat, 7 Apr 2020 (fetch blocked; title only)](https://www.eestimetsaabiks.ee/7-04-2020-ema-poordus-kohtusse-peatamaks-keskkonnaamet-poolt-lubatud-rmk-raied-95-hektaril-metsise-elupaigas/)
- [Postimees: court halted logging for nesting season (Telise, 2021)](https://www.postimees.ee/7251368/pretsedent-kohus-peatas-metsaraie-lindude-pesitsusajaks)
- [Koiduaeg: logging continues in nesting season (Anija, Elva–Pikasilla, Põltsamaa, 2025)](https://koiduaeg.ee/linnurahu-ajal-jatkuvad-raietood-looduskaitsjad-suudistavad-susteemset-loodushoiureeglite-eiramist/)
- [Keskkonnaamet: 17 fellings stopped for nesting peace, 2026](https://keskkonnaamet.ee/uudised/keskkonnaamet-peatas-sellel-aastal-pesitsusrahu-kaitseks-17-raiet)
- [ERR News: Supreme Court dismisses foresters' appeals over logging restrictions](https://news.err.ee/1609915060/supreme-court-dismisses-foresters-appeals-over-logging-restrictions)
- [Forest Litigation Collaborative: Natura 2000 logging case, Estonia (Haanja photo coordinate)](https://forestlitigation.org/cases/natura-2000-logging-estonia/)
- [ERR: logging suspended on 42,358 ha of Natura habitats, 2022](https://www.err.ee/1608490472/riigi-otsus-peatada-raie-12-000-hektaril-natura-aladel-pahandas-metsaomanikke)
- [National GeoServer WFS (layers used: metsaregister:teatis, teatis_arhiiv, eraldis, pesitsusrahu_maatriks, eelis:kr_hyvitusala, baasandmed:ehak_asustus, etak:e_501_tee_j)](https://gsavalik.envir.ee/geoserver/ows?service=WFS&request=GetCapabilities)
- Not fetched (blocked by the site): minuaeg.com Soomaa court article, Eesti Metsa Abiks pages. A Soomaa National Park felling case exists but I could not read it, so it is not in the table.

## Could not verify

- Any contested notice number. No public source gave one.
- Whether the 3 Reiu, 3 Ikla, 2 Sõmerpalu and 2 Telise notices I scored are among the contested ones.
- The "about 40 RMK notices" for Ikla (found 4 RMK-tagged final-felling or thinning notices plus 33 untagged in the corridor).
- Case 3's place and the 95 ha figure (title only).
- Nesting-matrix colours before cutting for any past case.
