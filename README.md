# EKO-Guard Interactive Dashboard

Proactive environmental auditing prototype for Estonian NGOs.  
Fetches **latest** logging permits (Metsaregister) and NGO protection layers (EELIS bird areas + peatlands), runs spatial intersection checks, and drafts injunction letters.

**GitHub:** https://github.com/leohsuofnthu/eko-guard

## Features

- Live WFS layers via Estonian GeoServer (`gsavalik.envir.ee`)
- Region + date-window filters (Karula → all Estonia, last 7/30/90 days)
- Watch alerts: browser notifications + optional webhook, auto-refresh poll
- Newest Metsaregister permits (`sortBy=otsus_kinnitatud_kp`)
- Spatial rules filter: EOÜ bird areas ↔ SOO peatlands
- Alert panel + map fly-to on alert click
- Permit metadata including official decision reason
- AI-style legal draft modal for conflict permits
- Esri World Imagery basemap + place labels

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:5173 — Vite proxies `/api/*` to government WFS endpoints.

## Deploy free on Render

1. Open https://github.com/leohsuofnthu/eko-guard
2. In GitHub → **Settings → Applications → Render → Configure**, grant access to **`eko-guard`**
3. [dashboard.render.com](https://dashboard.render.com) → **New** → **Blueprint** (uses `render.yaml`)  
   **or** **Static Site** with:
   - Build: `npm install && npm run build`
   - Publish: `dist`
4. Deploy — live WFS works via `/api/*` rewrite proxies

### Alternative: Vercel

`vercel.json` is included. Import the same repo at [vercel.com/new](https://vercel.com/new).

## Tech stack

- Vite + React + TypeScript + Tailwind CSS v4
- react-leaflet, @turf/turf, lucide-react

## Data sources

- Metsaregister WFS — `metsaregister:teatis`
- EELIS WFS — `eelis:kr_linnuala` (birds), `eelis:sood` (peatlands)
