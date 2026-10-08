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

## Deploy your copy

1. [vercel.com/new](https://vercel.com/new) → import `leohsuofnthu/eko-guard`  
2. Deploy (no keys needed)  
3. Check: map loads · alerts explain · **Write a letter** works  

Also: [Render](https://dashboard.render.com) via `render.yaml`.

<details>
<summary>Local / developers</summary>

```bash
npm install && npm run dev   # http://127.0.0.1:5173
npm run test:retrieval
```

Optional AI wording (local only): `.env.example` → `.env`, `VITE_EXPLAIN_API=1`, `EXPLAIN_PROVIDER=ollama` or `openai`.

Vite · React · Leaflet · Turf · static `dist/` + GeoServer rewrites in `vercel.json`.
</details>
