# EKO-Guard Interactive Dashboard

Proactive environmental auditing prototype for Estonian NGOs.  
Fetches live logging permits (Metsaregister) and protected bird areas (EELIS), runs spatial intersection checks, and drafts injunction letters.

## Features

- Live WFS layers via Estonian GeoServer (`gsavalik.envir.ee`)
- Spatial conflict detection with Turf.js
- Alert panel + map fly-to on alert click
- Permit metadata including official decision reason (`otsuse_pohjendus`)
- AI-style legal draft modal for conflict permits
- OpenTopoMap basemap (free, no API key)

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:5173 — Vite proxies `/api/*` to the government WFS endpoints (CORS bypass).

## Production demo (Vercel, free)

This repo includes `vercel.json` rewrites so live WFS keeps working after deploy:

| App path | Proxies to |
|----------|------------|
| `/api/eelis/*` | `https://gsavalik.envir.ee/geoserver/eelis/*` |
| `/api/metsaregister/*` | `https://gsavalik.envir.ee/geoserver/metsaregister/*` |

### Deploy in ~2 minutes

1. Open the repo: https://github.com/ryanhsu-discuss/eko-guard
2. Go to [vercel.com/new](https://vercel.com/new) → **Import** `ryanhsu-discuss/eko-guard`
3. Framework preset: **Vite** (auto-detected). Build: `npm run build`, output: `dist`
4. Deploy — no env vars required. Live WFS works via `vercel.json` rewrites.

Or with CLI:

```bash
npx vercel --prod
```

## Tech stack

- Vite + React + TypeScript
- Tailwind CSS v4
- react-leaflet + OpenTopoMap
- @turf/turf
- lucide-react

## Data sources

- [Metsaregister WFS](https://gsavalik.envir.ee/geoserver/metsaregister/ows) — `metsaregister:teatis`
- [EELIS WFS](https://gsavalik.envir.ee/geoserver/eelis/ows) — `eelis:kr_linnuala` (Natura 2000 bird areas)

Category I species habitats are not public in EELIS; the demo uses public bird areas instead. If a live fetch fails, the app falls back to mock GeoJSON.
