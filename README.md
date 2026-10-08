# EKO-Guard Interactive Dashboard

Proactive environmental auditing prototype for Estonian NGOs.  
Fetches **latest** logging permits (Metsaregister) and NGO protection layers (EELIS), runs spatial intersection checks, and drafts injunction letters.

**GitHub:** https://github.com/leohsuofnthu/eko-guard  
**Live:** https://eko-guard-live.vercel.app

## Features

- Live WFS layers via Estonian GeoServer (`gsavalik.envir.ee`), proxied as `/api/*`
- Defaults to **All Estonia**; auto-loads on open with progress UI (permits first, then habitats/conflicts)
- Session audit cache; region + date-window filters (parks, counties, south Estonia, national; last 7/30/90 days)
- Map locked to the selected region (or Estonia in overview); **Reset view** reframes and clears permit focus
- Pressure overview: national heat clusters → permit list → polygon detail
- Alert click flies to the permit with a yellow outline and dimmed habitats
- Habitat layers: bird SPA, peatlands, VEP, Natura sites, kaitsealad, hoiualad (all overlaps reported)
- Felling-type filters (work codes) with map legend
- Watch alerts: browser notifications + optional webhook, auto-refresh poll
- Newest Metsaregister permits (`sortBy=otsus_kinnitatud_kp`) + official decision reason
- Legal triage: tag-gated corpus (`law` / `explainer` / `procedure`) with confidence gating — peat alerts cannot pull bird-only §§
- Three evidence streams on alerts: map conflict · official `otsuse põhjendus` · our citations + citizen “why this matters”
- Template injunction draft (editable); optional **local Ollama** polish in lab mode
- Harm / risk scorecard: nearby permits (3 km), dispute & validity clocks, ownership heuristic, drainage — planned logging only
- Compact three-column UI; Esri World Imagery + place labels

```bash
npm run test:retrieval   # golden checks for anti-misleading retrieval
```

### Lab mode: LLM polish (Ollama or OpenAI)

Public Vercel stays template-only. On your machine:

1. Copy `.env.example` → `.env` and set `VITE_EXPLAIN_API=1`
2. Choose backend with **`EXPLAIN_PROVIDER`**:
   - `ollama` (default) — install [Ollama](https://ollama.com), set `OLLAMA_MODEL` (`ollama list` / `ollama pull qwen3:4b`)
   - `openai` — set `OPENAI_API_KEY`, optional `OPENAI_BASE_URL` / `OPENAI_MODEL` (OpenAI-compatible: OpenRouter etc.)
3. `npm run dev` — open a conflict alert → **Write a letter** → **Make the wording simpler**

`/api/explain` is Vite-dev middleware: re-resolves corpus chunks by id, then calls the selected provider. On failure, templates still work. Restart `npm run dev` after changing `.env`.

## Local development

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173 (or http://localhost:5173). Vite proxies `/api/*` to government WFS.

If the browser cannot reach the server on Windows, bind explicitly:

```bash
npm run dev -- --host 127.0.0.1
```

## Deploy (Vercel)

Production is on Vercel (`eko-guard-live`). `vercel.json` rewrites `/api/eelis` and `/api/metsaregister` to GeoServer.

```bash
npx vercel --prod
```

Or import the repo at [vercel.com/new](https://vercel.com/new) (framework: Vite, output: `dist`).

### Alternative: Render

`render.yaml` defines a static site with the same `/api/*` rewrites. Connect the GitHub repo in the [Render dashboard](https://dashboard.render.com) as a Blueprint or Static Site (`npm install && npm run build` → `dist`).

## Tech stack

- Vite + React + TypeScript + Tailwind CSS v4
- react-leaflet, @turf/turf, lucide-react

## Data sources

- Metsaregister WFS — `metsaregister:teatis`
- EELIS WFS — `kr_linnuala`, `sood`, `kr_vep`, `kr_loodusala`, `kr_kaitseala`, `kr_hoiuala`
