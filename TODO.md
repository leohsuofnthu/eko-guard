# TODO

Where the work stands (9 Nov 2026) and what is left.

## Running now (on one computer; stops if it sleeps, and every command below resumes where it stopped)

- [x] **History load.** Done on 9 Nov: 929,528 notices from 2016-11-09 (the register has nothing earlier), 131 months, none failed, 581 MB.
- [ ] **Score the last 30 days again from the stored copy** (replaces the `v5-live` scores): `cd ingest && node dist/cli.cjs score --since 2026-10-10 --limit 9000`
      (about 65 minutes for 7,700 notices), then `node dist/cli.cjs feed` so the map's list and pins use the new scores.

## Ready, waiting for you

- [x] **Nightly workflow** written: `.github/workflows/nightly.yml` loads the last 3 days, scores what is new, writes and commits `public/rank-feed.json`.
      It does nothing until the repository secret `DATABASE_URL` exists, and scheduled runs only start once it is on main.
- [x] **`copy` command** to move the whole database to a managed host. Tested on one computer: all 7 tables identical, content hashes equal, 36 s.
      Not tested against a managed host (they need an SSL connection; the connection code does not set SSL by itself).

## Needs you

- [ ] **Merge PR #10** (squash and merge, as for #7 to #9). It carries the Look first list, the calmer overview, the time
      window fix and the small-area rule.
- [ ] **Where the nightly job and a managed Postgres live, and how `rank-feed.json` is published.** Without these the live
      map has no ranked list and nobody else can use the database or the MCP. About $5 to 15 a month for the database and
      the MCP; the full history is about 0.6 GB (measured), plus about 2.4 KB for each scored notice. See the deployment view in `docs/architecture.md`. The database comes first.
- [ ] **A source for the Ikla case** (`ingest/cases/contested.json`): still "confirm against the court document".
- [ ] **Software licence** before the repo goes public (none today).
- [ ] **Species display.** Kept for now; an NGO member says it could be illegal. Suggested: hide single points and names.
- [ ] Confirm the terms of the Esri imagery and the Land Board basemaps.
- [ ] Rename the repository, the Vercel project and the demo address from EKO-Guard to Cumulus.

## Build next

- [ ] **Detail panel, reasons first.** The rank card has the points; the panel could lead with why the notice is on the list.
- [ ] **National overview.** Aggregate by county or municipality and load notices for the visible area. Today a 90-day
      window shows the newest 2,000 of about 21,000; the "Near habitat" list compares against only 40 designated-area
      polygons per layer nationally.
- [ ] **Measure drawing 2,000 notices**, and check the rank pins at phone width. Neither was checked.
- [ ] **A failed night should tell someone.** Runs are logged in `run`, nobody reads it. Also, nightly sees notices by
      approval date, so one changed or annulled later is missed.
- [ ] Let the map call `screenNotice` directly instead of the same steps in `useFocusAnalysis`, so the three entry points
      cannot drift apart.
- [ ] Satellite tree cover in the MCP (today it is notice records only). Set `VITE_TREECOVER_API` in Vercel to show the
      satellite button on the live map, and check the Fly service again.

## Checking the rank

- [ ] **More known cases, each with a source.** 20 notices from 3 disputes so far, 16 of them one forest (interim
      suspension, case 3-22-160). Aim for about 30 from different places.
- [ ] **Data the rank cannot see.** It ranks the Käo forest notices like random ones: their grounds (eagle and woodpecker
      habitat, green network, general plan) are in no public layer we use. A gap in the data, not in the point values.
- [ ] The 10 ha floor for designated areas and every other point value are untuned first guesses.
- [ ] The dispute window is estimated as 30 days from approval (Code of Administrative Court Procedure § 46). When it starts
      for someone who was not notified was left open in the court order we read.
- [ ] Satellite model checked in one region only; the baselines are 63 circles.
