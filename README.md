# EKO-Guard Interactive Dashboard

Proactive environmental auditing prototype for Estonian NGOs.  
Fetches **latest** logging permits (Metsaregister) and protection layers (EELIS), runs spatial intersection checks, shows citizen-first evidence, and drafts injunction letters.

**GitHub:** https://github.com/leohsuofnthu/eko-guard  
**Live:** https://eko-guard-live.vercel.app

## Architecture

Everything spatial and legal runs **in the browser**. Production only needs a static host plus CORS-safe WFS proxies. LLM polish is **opt-in lab mode** (local Vite middleware) — not part of the public deploy.

```mermaid
flowchart TB
  subgraph Browser["Browser (React + Leaflet + Turf)"]
    UI["Map · Alerts · Evidence · Letter draft"]
    SE["spatialEngine\nWFS fetch · intersects · heat clusters"]
    LA["legalAgent\ntag-gated corpus · confidence · templates"]
    UI --> SE
    UI --> LA
    SE -->|"conflicts + reasons"| LA
  end

  subgraph Edge["Host proxy (dev Vite / prod Vercel·Render)"]
    P1["/api/metsaregister → GeoServer"]
    P2["/api/eelis → GeoServer"]
  end

  GS["Estonian GeoServer\ngsavalik.envir.ee\nMetsaregister · EELIS"]

  SE --> P1 --> GS
  SE --> P2 --> GS

  subgraph Lab["Lab only — npm run dev + VITE_EXPLAIN_API=1"]
    EXP["POST /api/explain\n(vite-plugin-explain)"]
    OLL["Ollama\nEXPLAIN_PROVIDER=ollama"]
    OAI["OpenAI-compatible\nEXPLAIN_PROVIDER=openai"]
    UI -.->|"optional polish"| EXP
    EXP --> OLL
    EXP --> OAI
  end

  CORPUS["Bundled legal corpus\nlaw · explainer · procedure"]
  CORPUS --> LA
  CORPUS -.-> EXP
```

**Flow in short**

1. Load permits + habitat polygons through `/api/*` (proxy avoids browser CORS).
2. Turf intersects them → conflict alerts, map focus, risk scorecard.
3. `legalAgent` retrieves only tag-matched law/explainer chunks (gates + diversify) → citizen “why / next” + template letter.
4. Optionally (lab), `/api/explain` rewrites wording via Ollama or an OpenAI-compatible API using the **same** grounded chunk ids.

```bash
npm run test:retrieval   # golden checks for anti-misleading retrieval
```

## Features

- Live WFS via GeoServer, proxied as `/api/eelis` and `/api/metsaregister`
- Defaults to **All Estonia**; progress UI; region + date filters; session audit cache
- Heat clusters → permit list → polygon detail; alert click focuses map (yellow + dim)
- Habitats: bird SPA, peatlands, VEP, Natura, kaitsealad, hoiualad
- Tag-gated legal triage + citizen evidence panels + editable template letter
- Optional lab LLM polish (`EXPLAIN_PROVIDER=ollama` | `openai`)
- Watch alerts (browser notifications + optional webhook)

## Quick start (local)

Requires **Node 20+** and npm.

```bash
git clone https://github.com/leohsuofnthu/eko-guard.git
cd eko-guard
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. Vite proxies WFS for you — no API keys required for the core dashboard.

If the browser cannot reach the server on Windows:

```bash
npm run dev -- --host 127.0.0.1
```

### Optional: lab LLM polish

Public Vercel stays template-only. On your machine only:

1. Copy `.env.example` → `.env` and set `VITE_EXPLAIN_API=1`
2. Set **`EXPLAIN_PROVIDER`**:
   - `ollama` (default) — [Ollama](https://ollama.com) running; set `OLLAMA_MODEL` (`ollama list` / `ollama pull qwen3:4b`)
   - `openai` — set `OPENAI_API_KEY`; optional `OPENAI_BASE_URL` / `OPENAI_MODEL` (OpenRouter etc.)
3. Restart `npm run dev` → conflict alert → **Write a letter** → **Make the wording simpler**

On failure, templates still work. Never commit `.env` (it is gitignored).

| Variable | Used in | Purpose |
| --- | --- | --- |
| `VITE_EXPLAIN_API` | Client + Vite | `1` enables polish CTA / `/api/explain` in **dev** |
| `EXPLAIN_PROVIDER` | Vite middleware | `ollama` or `openai` |
| `OLLAMA_*` | Vite middleware | Local OSS backend |
| `OPENAI_*` | Vite middleware | Cloud / OpenAI-compatible backend |

## Deploy (production)

Production is a **static Vite build**. You do **not** need Ollama, OpenAI keys, or a Node server. You **do** need the `/api/eelis` and `/api/metsaregister` rewrites (already in `vercel.json` / `render.yaml`) so the browser can call GeoServer without CORS errors.

### Option A — Vercel (recommended)

Live reference: https://eko-guard-live.vercel.app

**Import from GitHub**

1. Open [vercel.com/new](https://vercel.com/new) and import `leohsuofnthu/eko-guard` (or your fork).
2. Framework: **Vite** (or leave auto-detect). Build: `npm run build` · Output: `dist`.
3. Leave Environment Variables empty for a public mirror of the live app.
4. Deploy. `vercel.json` already rewrites:
   - `/api/eelis/*` → `https://gsavalik.envir.ee/geoserver/eelis/*`
   - `/api/metsaregister/*` → `https://gsavalik.envir.ee/geoserver/metsaregister/*`

**CLI**

```bash
npm install
npx vercel --prod
```

**After deploy, check**

- Map loads and permits appear (WFS proxy works).
- Opening a conflict alert shows evidence + **Write a letter** (templates).
- LLM polish is **not** expected on Vercel (no Vite explain middleware in production).

### Option B — Render

`render.yaml` defines a static site with the same WFS rewrites.

1. [Render dashboard](https://dashboard.render.com) → New → Blueprint (or Static Site).
2. Connect the GitHub repo.
3. Build: `npm install && npm run build` · Publish: `dist`.
4. Confirm routes for `/api/eelis/*` and `/api/metsaregister/*` match `render.yaml`.

### Option C — Any static host

```bash
npm install
npm run build
```

Serve `dist/`, and configure equivalent reverse-proxy rewrites for `/api/eelis` and `/api/metsaregister` to GeoServer (see `vercel.json`). Without those rewrites, WFS calls fail in the browser.

### Production vs lab

| Capability | Local `npm run dev` | Vercel / Render |
| --- | --- | --- |
| Map + WFS audit | Yes (Vite proxy) | Yes (platform rewrites) |
| Legal evidence + template letter | Yes | Yes |
| LLM wording polish | Yes if `.env` lab flags set | No (templates only) |

## Tech stack

- Vite + React + TypeScript + Tailwind CSS v4
- react-leaflet, @turf/turf, lucide-react

## Data sources

- Metsaregister WFS — `metsaregister:teatis`
- EELIS WFS — `kr_linnuala`, `sood`, `kr_vep`, `kr_loodusala`, `kr_kaitseala`, `kr_hoiuala`
