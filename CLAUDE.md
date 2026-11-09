# Cumulus Impact Atlas

React + Vite + Leaflet + TypeScript map (`src/`), MCP server (`mcp/`), Postgres ingest/scoring pipeline (`ingest/`), Python tree-cover service (Fly app `cumulus-tree`). Data: Metsaregister public WFS (`https://gsavalik.envir.ee/geoserver`) and EELIS zone layers.

## Rules
- Update the README files when behaviour changes. Plain words first, details after.
- The triage rank (`src/services/triageRank.ts`) is a work-list ordering, not a risk measure or legal finding. Never describe it as the chance a notice is illegal.
- Flag small samples. Calibration so far: 20 known notices from 3 disputes + 48 random notices; point values are untuned first guesses.
- A layer that fails to load must read "not measured", never "none".
- Map and stored scores share one formula (`triageRank.ts`); change it in one place and keep both in step.
- Never ask for tokens or secrets in chat; never commit `.env` or `DATABASE_URL`.
- Contested cases in `ingest/cases/contested.json` need a source URL each; mark unconfirmed ones and let the user confirm.

## CQL gotchas
- `BBOX(shape,w,s,e,n,'EPSG:4326')` needs the quoted CRS.
- The `bbox` param cannot be combined with `cql_filter`.
- Coordinates are lon,lat. Use `propertyName` to limit payload.

## Commands
- App: `npm ci`, `npx vitest run` (39 tests), `npx tsc --noEmit`, `npm run build`
- MCP: `npm ci` in the repo root first (the MCP bundles `src/`), then in `mcp/`: `npm ci`, `npm run build`, `npm start` (port 8787), `npm run smoke`
- Ingest: root `npm ci`, then in `ingest/`: `npm ci`, `npm run build`, then `node dist/cli.cjs migrate | regions | backfill --from 2025-01 | score | top | status | nightly`; also `npm run calibrate`, `compare`, `itest`, `localdb` (local Postgres on :54330, data in ~/.cumulus-pg)
- Docs: `README.md` (overview and map), `mcp/README.md`, `ingest/README.md`; keep them short and in step with the code

## Deploy
- MCP: `fly deploy -c fly.mcp.toml --app cumulus-mcp --remote-only --ha=false`
- Map: Vercel deploys from the branch; check `/?permit=50000436647`
- Nightly workflow: `.github/workflows/nightly.yml` (needs the `DATABASE_URL` secret, runs only from main). To move an existing database to a managed host: `node ingest/dist/cli.cjs copy` (see `ingest/README.md`)

## Known limits
Stand layer is a Jan 2025 snapshot; strictly protected species and military buffers are not public; dispute window assumed 30 days; nightly load sees notices by approval date only.
