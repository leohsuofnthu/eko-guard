# TODO

Where the work stands (8 Nov 2026) and what is left. Newest first within each group.

## For the demo

- [ ] **Finish scoring Pärnu, last 30 days.** About 625 of 843 notices were scored (`--live`) when it was stopped; the
      command skips what is done:
      ```powershell
      cd ingest; npm run localdb                      # window 1, leave open
      $env:DATABASE_URL="postgres://cumulus:cumulus@localhost:54330/cumulus"   # window 2
      node dist/cli.cjs score --county 0068 --since 2026-10-09 --live --limit 1000
      ```
- [ ] **Run the county question** with the MCP started with `DATABASE_URL` set
      (`cd mcp; node dist/server.cjs`): "What should I look at first in Pärnu county from the last 30 days?"
- [ ] **Fill in step 4** of `docs/demo.md` and the showcase page with the real answer and timing.

## National copy (local Postgres, `~/.cumulus-pg`)

- [ ] **Finish the history load.** Loaded: 2021-10 to 2026-11, 2019-10 to 2019-12, 2017-05 to 2017-12. Missing:
      2016-01 to 2017-04, 2018-01 to 2019-09, 2020-01 to 2021-09. Resumable; done months are skipped. Several runs over
      different years can go side by side:
      ```powershell
      node dist/cli.cjs backfill --from 2016-01
      ```
- [ ] **Re-score from the stored copy** once the history is complete: a normal `score` run redoes the `v4-live` scores.

## Needs a decision or input

- [ ] **Source URLs for the contested cases** in `ingest/cases/contested.json` (Reiu ×3, Ikla). The project rules require
      one per case; Ikla is still "confirm against the court document".
- [ ] **Merge PR #9** after review.
- [ ] **Pick a software license** before the repo goes public (none today).
- [ ] **Go public** when wanted: MCP on Fly (`fly.mcp.toml`) plus a managed Postgres (the full history is about
      1-1.5 GB, more than the free tiers allow), `DATABASE_URL` as a Fly secret and a GitHub secret, and the nightly
      workflow moved from `ingest/nightly-ingest.workflow.yml` to `.github/workflows/`. Roughly $5-15 a month.

## Later

- [ ] **More known cases with sources.** Calibration has 4 known cases and 48 random notices; aim for about 30 cases
      before tuning any point values.
- [ ] **Let the map call `screenNotice` directly** instead of running the same steps in `useFocusAnalysis`, so the three
      entry points cannot drift apart again.
- [ ] **Satellite tree cover in the MCP** (today the MCP is notice-record only).
