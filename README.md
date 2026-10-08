# EKO-Guard

**Spot logging permits that may clash with protected nature — then draft a letter.**

[Live demo](https://eko-guard-live.vercel.app) · [GitHub](https://github.com/leohsuofnthu/eko-guard)

## Website flow

```mermaid
flowchart LR
  A["1 Open site\nEstonia loads"] --> B["2 Scan map\n& alert list"]
  B --> C["3 Tap alert\nMap focuses yellow"]
  C --> D["4 Read why\nWhat / Why / Next"]
  D --> E["5 Write letter\nEdit · send yourself"]

  style A fill:#e8f5e9,stroke:#2e7d32
  style B fill:#fff8e1,stroke:#f9a825
  style C fill:#e3f2fd,stroke:#1565c0
  style D fill:#f3e5f5,stroke:#7b1fa2
  style E fill:#fce4ec,stroke:#c62828
```

| | Do | See |
| ---: | --- | --- |
| **1** | Open the live site | All Estonia loads (permits + nature maps) |
| **2** | Optionally filter region / days / layers | Heat hotspots + conflict alerts |
| **3** | Tap a hotspot or **Possible nature conflict** | Map flies there · yellow outline |
| **4** | Read the short story | What we found · Why it matters · What you can do |
| **5** | **Write a letter** | Editable draft (not legal advice) |
| **+** | Watch / Reset view | Notifications for new alerts · clear focus |

Left = filters · Center = map · Right = alerts → letter popup.

## How it works (tech + legal)

```mermaid
flowchart LR
  WFS["Government WFS\npermits + habitats"] --> Map["Browser\nTurf overlap"]
  Map --> Alert["Conflict alert"]
  Alert --> Legal["legalAgent\ntag-gated corpus"]
  Legal --> UI["Citizen text\n+ §§ + letter"]
  UI -.->|lab only| LLM["Optional LLM\nsame chunks only"]

  style WFS fill:#e8f5e9,stroke:#2e7d32
  style Map fill:#fff8e1,stroke:#f9a825
  style Alert fill:#ffebee,stroke:#c62828
  style Legal fill:#e3f2fd,stroke:#1565c0
  style UI fill:#f3e5f5,stroke:#7b1fa2
  style LLM fill:#fff3e0,stroke:#ef6c00,stroke-dasharray: 4 3
```

**Map side** — Vite/React app in the browser. `/api/metsaregister` and `/api/eelis` proxy Estonian GeoServer (CORS). Turf intersects permit polygons with habitat layers (birds, peat, VEP, Natura, …). Hits become alerts; heat clusters summarize pressure.

**Legal side** — No cloud lawyer. A curated corpus (`law` · `explainer` · `procedure`) is retrieved **in the browser** from the alert’s habitat tags:

| Piece | Role |
| --- | --- |
| **Tag gate** | Peat conflicts can’t pull bird-only §§ (and the reverse). Multi-habitat alerts diversify top cites. |
| **Confidence** | `high` = map match + Board reason · `medium` = map only · `blocked` = don’t auto-draft |
| **UI** | Templates fill What / Why / Next; letter cites retrieved chunk ids |
| **LLM (optional, local)** | Re-ranks gated law candidates + rewrites wording — still can’t invent statutes or bypass the gate |

Golden checks: `npm run test:retrieval`. Public Vercel = templates only; AI polish needs lab `.env` (`EXPLAIN_PROVIDER=ollama` \| `openai`).

## Deploy your copy

1. [vercel.com/new](https://vercel.com/new) → import `leohsuofnthu/eko-guard`  
2. Deploy (no keys) · rewrites already in `vercel.json`  
3. Check: map · alerts · **Write a letter**  

Also: Render via `render.yaml`.

<details>
<summary>Local / stack</summary>

```bash
npm install && npm run dev   # http://127.0.0.1:5173
```

Vite · React · TS · Tailwind · Leaflet · Turf · static `dist/`.  
Lab AI: `.env.example` → `VITE_EXPLAIN_API=1` + provider vars.
</details>
