# EKO-Guard Interactive Dashboard

Proactive environmental auditing prototype for Estonian NGOs.  
Fetches **latest** logging permits (Metsaregister) and NGO protection layers (EELIS bird areas + peatlands), runs spatial intersection checks, and drafts injunction letters.

**GitHub:** https://github.com/leohsuofnthu/eko-guard

## Features

- Live WFS layers via Estonian GeoServer (`gsavalik.envir.ee`)
- Progressive audit: permits-first heat, then habitats/conflicts; session cache; auto-load on open
- Region + date-window filters (Karula, Soomaa, Lahemaa, counties → all Estonia; last 7/30/90 days)
- Pressure overview: Estonia-scale heat clusters → permit list → polygon detail map
- Watch alerts: browser notifications + optional webhook, auto-refresh poll
- Newest Metsaregister permits (`sortBy=otsus_kinnitatud_kp`)
- Spatial rules: bird SPA, peatlands, VEP, Natura habitat sites, kaitsealad, hoiualad (all reported on overlap)
- Alert panel + map fly-to on alert click
- Permit metadata including official decision reason
- Legal triage agent: curated LKS / Forest Act / KeHJS / EU Natura corpus → risk brief + cited injunction draft
- Harm / risk scorecard: cumulative nearby permits (3 km), dispute & validity clocks, ownership heuristic, drainage signal — planned logging only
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
- EELIS WFS — `kr_linnuala`, `sood`, `kr_vep`, `kr_loodusala`, `kr_kaitseala`, `kr_hoiuala`
