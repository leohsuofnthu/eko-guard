# EKO-Guard

**Spot logging permits near protected nature, then see what else is happening around them.**

[Live demo](https://eko-guard-live.vercel.app) · [GitHub](https://github.com/leohsuofnthu/eko-guard)

## What you do

1. Open the site — Estonia loads live permits and nature layers.
2. Pick an area and a time window in the left bar.
3. Tap an alert or a permit polygon — the map frames the surroundings and a **popup opens on the polygon**.
4. Read the popup: two separate tiers, a suggested next step, the evidence, and what the screen cannot see. The dashed ring is the radius; dots are nearby clearcuts (red), mining (grey), peat (purple) and protected species (green).

Left = area and filters · Centre = map · Right = alert list.

## What the popup tells you

| Part | Meaning |
| --- | --- |
| **Pressure around** (Low / Medium / High) | How much cutting and extraction already surrounds the permit |
| **Sensitivity** (High / Medium / None on record) | What could be harmed: habitat overlap and protected species nearby |
| **Suggested next step** | e.g. "Read the notice and the Board's reason, then check the site" |
| **Evidence** | Raw facts with counts and nearest distance; hover a line for its source and limits |
| **What this screen cannot see** | Known blind spots, always shown |
| **Days left to challenge** | From the approval date |

The two tiers are never added together: a quiet landscape with a nest next to it and a heavily cut landscape with nothing recorded are different situations.

### Sensitivity rules (not a score)

- **High** if the permit overlaps a protected habitat layer, **or** a protected bird record lies within 200 m (a typical eagle-zone distance).
- **Medium** if any protected species is recorded within the radius.
- **None on record** otherwise. This is *not* "safe": exact sites of the most protected species (categories I–II) are hidden from public data.

### Pressure tier

Pressure comes from five sources, each scored by density and combined so no single source dominates:

| Source | Layer |
| --- | --- |
| Other logging permits | Metsaregister `teatis` (loaded window only; a notice is intent, not proof of felling) |
| Past clearcuts | `veeveeb:lageraiealad` (2011–2016 only) |
| Mining | `kpo_avalik_ressurss_251`, `katri:usage_give_mining_action` |
| Peat extraction | `etak:e_307_turbavali_a` |
| Protected species (each counted once) | `eelis:liigi_alamkirjed_avalik` |

```
filter:   ignore items beyond the radius or older than the look-back window
weight:   points = magnitude × distance weight × age weight × felling weight
          magnitude        = area in ha (cap 50) · 2 per species, 4 per bird
          distance weight  = 1 − distance / radius
          age weight       = 0.5 ^ (age / half-life)   (5 y permits and clearcuts, 10 y species)
          felling weight   = 1 for clear-cutting / regeneration felling, 0.4 for thinning and sanitary felling
density:  Σ points / (100 × π × radius² / 3)           (so widening the radius does not inflate it)
per source: 100 × (1 − exp(−density / scale))          (scale 0.08, species 0.15)
combined: 100 × (1 − Π (1 − per source / 100))         → High ≥ 50 · Medium ≥ 25 · Low
```

The radius (0.5–10 km) and look-back (1–15 years) are adjustable in the popup and recalculate instantly.

### Caveats

- **A screening aid, not a legal finding.** Scales, half-lives, felling weights and tier cut-offs are uncalibrated heuristics (`src/config/accumulatedImpact.ts`). Only the 200 m bird distance has a source, and it is an approximation.
- Registered mineral deposits are not the same as active extraction.
- Other permits come only from the loaded date window; layers are capped per request (the popup says when partial); clearcut data stops at 2016; stand age and key habitats beyond the checked layers are not yet covered.
- No published validation exists for scores like this. The sensible next step is to back-test against cases your team knows were contested.

Code: scoring and tiers in `src/services/accumulatedImpact.ts`, layer fetching in `src/services/pressureLayers.ts`, popup in `src/components/map/ImpactDetail.tsx` and `FocusImpactLayer.tsx`.

## Deploy your copy

1. [vercel.com/new](https://vercel.com/new) → import `leohsuofnthu/eko-guard`
2. Deploy (no keys) · rewrites already in `vercel.json`

Also: Render via `render.yaml`.

<details>
<summary>Local / stack</summary>

```bash
npm install && npm run dev   # http://127.0.0.1:5173
```

Vite · React · TS · Tailwind · Leaflet · Turf · static `dist/`. `/api/*` proxies the Estonian GeoServer (CORS).
</details>
