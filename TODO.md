# TODO

Where the work stands (16 Nov 2026) and what is left. Running the live system: `docs/operations.md`.

## Done

- [x] **Live end to end** (16 Nov): Neon database (930,084 notices since 2016-11-09, 582 MB), nightly job on GitHub
      Actions, map with the Look first list and the Areas tab on Vercel, MCP on Fly.
- [x] Last 30 days scored from the stored copy (6,578 of 6,579 notices at score version v5; v6 needs a rescore after it ships).
- [x] Satellite tree-cover check removed (Nov 2026): the model, its Fly app `cumulus-tree` and the satellite-aware tiers are gone; pressure is records only.

## Watch in the first weeks

- [ ] **The first scheduled nightly runs.** Check that they load, score and commit (`gh run list --workflow nightly`).
      GitHub starts them hours late; a run under a minute did nothing.
- [ ] **Fly billing** once a week while people try the MCP. Under $5 a month is waived.
- [ ] **Usability test** with about 5 people from the NGO (task script in English is ready). Watch whether people read
      the rank as a chance of illegality, and whether anyone uses the feeds.

## Needs you

- [ ] **A source for the Ikla case** (`ingest/cases/contested.json`): still "confirm against the court document".
- [ ] **Software licence** before the repo goes public (none today).
- [ ] **Species display.** Kept for now; an NGO member says it could be illegal. Suggested: hide single points and names.
- [ ] Confirm the terms of the Esri imagery and the Land Board basemaps, and whether the Vercel Hobby plan fits NGO use.
- [ ] Rename the repository, the Vercel project and the demo address from EKO-Guard to Cumulus.
- [ ] Decide whether the MCP should require sign-in before its address is shared beyond the team.

## Build next

- [ ] **Email alerts** if testers do not use feed readers (needs storing addresses, so a privacy decision first).
- [ ] **Detail panel, reasons first.** The rank card has the points; the panel could lead with why the notice is on the list.
- [ ] **National overview.** Aggregate by county or municipality and load notices for the visible area. Today a 90-day
      window shows the newest 2,000 of about 21,000; the "Near habitat" list compares against only 40 designated-area
      polygons per layer nationally.
- [ ] **Measure drawing 2,000 notices**, and check the rank pins and the Areas tab at phone width. Neither was checked.
- [ ] **A failed night should tell someone beyond the GitHub email.** Also, nightly sees notices by approval date, so one
      changed or annulled later is missed.
- [ ] Let the map call `screenNotice` directly instead of the same steps in `useFocusAnalysis`, so the three entry points
      cannot drift apart.
- [ ] Estonian interface text.

## Checking the rank

- [ ] **More known cases, each with a source.** 153 notices from 28 disputes so far (Mustjõe 21 and Käo 16 confirmed from court documents; many others matched by date, place, count and area and marked unconfirmed). Biggest gap: capercaillie habitats are a closed layer, and Mustjõe ranks at a median of 3 (interim
      suspension, case 3-22-160). Aim for about 30 from different places.
- [ ] **Data the rank cannot see.** It ranks the Käo forest notices like random ones: their grounds (eagle and woodpecker
      habitat, green network, general plan) are in no public layer we use. A gap in the data, not in the point values.
- [ ] The 10 ha floor for designated areas and every other point value are untuned first guesses.
- [ ] The dispute window is estimated as 30 days from approval (Code of Administrative Court Procedure § 46). When it starts
      for someone who was not notified was left open in the court order we read.
- [ ] The baseline is 63 circles and fixed: write a records-only baseline sampler (the old one needed the removed satellite code), then rebuild with more circles.
