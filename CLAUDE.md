# Cumulus Impact Atlas

React + Vite + Leaflet + TypeScript map (`src/`), MCP server (`mcp/`), Postgres ingest/scoring pipeline (`ingest/`), Python tree-cover service (Fly app `cumulus-tree`). Data: Metsaregister public WFS (`https://gsavalik.envir.ee/geoserver`) and EELIS zone layers.

## Rules
- Update the README files when behaviour changes. Plain words first, details after.
- The triage rank (`src/services/triageRank.ts`) is a work-list ordering, not a risk measure or legal finding. Never describe it as the chance a notice is illegal.
- Flag small samples. Calibration so far: 153 known notices from 28 disputes (many unconfirmed) + 48 random notices; point values are untuned first guesses. Compare versions at the same random flag rate, and count disputes, not notices.
- A layer that fails to load must read "not measured", never "none".
- Map and stored scores share one formula (`triageRank.ts`); change it in one place and keep both in step.
- Never ask for tokens or secrets in chat; never commit `.env` or `DATABASE_URL`.
- Contested cases in `ingest/cases/contested.json` need a source URL each; mark unconfirmed ones and let the user confirm.

## CQL gotchas
- `BBOX(shape,w,s,e,n,'EPSG:4326')` needs the quoted CRS.
- The `bbox` param cannot be combined with `cql_filter`.
- Coordinates are lon,lat. Use `propertyName` to limit payload.

## Commands
- App: `npm ci`, `npx vitest run` (74 tests), `npx tsc --noEmit`, `npm run build`
- MCP: `npm ci` in the repo root first (the MCP bundles `src/`), then in `mcp/`: `npm ci`, `npm run build`, `npm start` (port 8787), `npm run smoke`
- Ingest: root `npm ci`, then in `ingest/`: `npm ci`, `npm run build`, then `node dist/cli.cjs migrate | regions | backfill --from 2025-01 | nightly | score | top | digest | feed | areas | status | copy`; also `npm run calibrate`, `compare`, `itest`, `localdb` (local Postgres on :54330, data in ~/.cumulus-pg)
- Docs: `README.md` (short entry and documentation map), `public/help/index.html` (users; diagram sources in `docs/help-diagrams.md`), `docs/architecture.md`, `docs/scoring.md`, `docs/satellite.md`, `docs/data-sources.md`, `docs/operations.md`, `mcp/README.md`, `ingest/README.md`; keep them short and in step with the code. A change to the rank or the model also changes the help page

## Deploy (all live; runbook in `docs/operations.md`)
- Map: Vercel deploys every push to `main` (https://eko-guard-live.vercel.app); check `/?permit=50000436647`
- Nightly: `.github/workflows/nightly.yml` on GitHub Actions, secret `DATABASE_URL`, commits `rank-feed.json`, `areas.json` and `feeds/` to `main`. Starts hours after 01:41 UTC
- Database: Neon Postgres, Frankfurt. The connection string lives in `~/.cumulus-db-url` (600), the GitHub secret and the Fly secret; never print it
- MCP: Fly app `cumulus-mcp` (https://cumulus-mcp.fly.dev/mcp): `fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false`, then `cd mcp && npm run smoke -- https://cumulus-mcp.fly.dev/mcp`
- Tree cover: Fly app `cumulus-tree`: `fly deploy --app cumulus-tree --remote-only --ha=false` from the repo root (never from `~`: Fly uploads the working directory)
- Changing a scoring rule: bump `SCORE_VERSION` in `ingest/src/score.ts`, rescore the last 30 days, redeploy the MCP

## Known limits
Stand layer is a Jan 2025 snapshot; strictly protected species and military buffers are not public; dispute window assumed 30 days; nightly load sees notices by approval date only.
