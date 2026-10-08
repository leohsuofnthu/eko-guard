# EKO-Guard

**Open a map of Estonia, see which new logging permits may clash with protected nature, understand why in plain language, and draft a letter.**

For NGOs and citizens. No account needed to try the live site.

| | |
| --- | --- |
| **Try it now** | [eko-guard-live.vercel.app](https://eko-guard-live.vercel.app) |
| **Source code** | [github.com/leohsuofnthu/eko-guard](https://github.com/leohsuofnthu/eko-guard) |

---

## What you do on the website

This is the main path most people follow:

```mermaid
flowchart TB
  Start(["Open the website"])
  Wait["Wait a moment while\npermits & nature maps load"]
  Overview["See Estonia overview\nHotspots = more pressure"]
  Narrow["Optionally narrow:\nregion · time window\nnature layers · felling types"]
  Pick["Click a hotspot\nor an alert in the list"]
  Focus["Map flies to that plot\nYellow outline = the permit"]
  Read["Read the story:\nWhat we found\nWhy it matters\nWhat you can do"]
  Letter["Write a letter\nEdit the draft · decide what to send"]
  Watch["Optional: turn on Watch\nto get notified about new alerts"]

  Start --> Wait --> Overview --> Narrow --> Pick --> Focus --> Read --> Letter
  Overview -.-> Watch

  style Start fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20
  style Wait fill:#f5f5f5,stroke:#9e9e9e,color:#424242
  style Overview fill:#fff8e1,stroke:#f9a825,color:#5d4037
  style Narrow fill:#fffde7,stroke:#fbc02d,color:#5d4037
  style Pick fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
  style Focus fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
  style Read fill:#f3e5f5,stroke:#7b1fa2,color:#4a148c
  style Letter fill:#fce4ec,stroke:#c62828,color:#880e4f
  style Watch fill:#e0f2f1,stroke:#00897b,color:#004d40
```

### Step by step

| | You do this | You see this |
| ---: | --- | --- |
| **1** | Open the live site | The dashboard starts loading **All Estonia** automatically |
| **2** | Wait for the progress to finish | Map fills in; alerts appear in the side panel |
| **3** | Look at the overview | Warmer “heat” clusters = places with more concerning permits |
| **4** | *(Optional)* Change filters on the left | Region (park / county / south / national), last 7 / 30 / 90 days, which nature layers and cutting types to include |
| **5** | Click a **cluster** or a **Possible nature conflict** alert | Map zooms in; that permit is outlined in **yellow** |
| **6** | Read the short explanation | **What we found** · **Why it matters** · **What you can do** — plus “More detail” for Board text & law links |
| **7** | Click **Write a letter** | A draft letter you can read and edit — **not legal advice**; you decide whether / how to send |
| **8** | *(Optional)* Turn on **Watch** | Browser can notify you when new conflict alerts show up |
| **9** | **Reset view** when you’re done | Map goes back to the region overview and clears the yellow focus |

```mermaid
flowchart LR
  subgraph Screen["What the screen looks like"]
    L["Left\nFilters & layers"]
    M["Center\nMap"]
    R["Right\nAlerts"]
  end

  L --- M --- R

  R -->|"tap alert"| M
  M -->|"yellow focus"| R
  R -->|"Write a letter"| Letter["Letter popup"]

  style L fill:#eceff1,stroke:#607d8b,color:#37474f
  style M fill:#e8f5e9,stroke:#43a047,color:#1b5e20
  style R fill:#ffebee,stroke:#e53935,color:#b71c1c
  style Letter fill:#fce4ec,stroke:#c62828,color:#880e4f
```

### A typical day for an NGO volunteer

1. Open the site in the morning → Estonia loads with recent permits.  
2. Scan the alert list for **Possible nature conflict**.  
3. Tap one near a place you care about → map jumps there.  
4. Check **Why it matters** (and “More detail” if you want the Board’s written reason).  
5. If it looks serious → **Write a letter**, edit names/dates, save or send yourself.  
6. Optionally leave **Watch** on so new alerts don’t get missed.

> The public site always gives you the map, explanations, and letter **templates**.  
> Extra “make the wording simpler” with AI is only available if someone sets that up on their own computer — not on the live demo.

---

## Put a copy online

No accounts, databases, or AI keys needed for the public app.

1. Go to **[vercel.com/new](https://vercel.com/new)**  
2. Import **`leohsuofnthu/eko-guard`** (or your fork)  
3. Click **Deploy** (leave settings as they are)  
4. Open the URL you get → follow the user flow above  

**It worked if:** the map shows permits, alerts open with an explanation, and **Write a letter** appears.

Also works on [Render](https://dashboard.render.com) via the included `render.yaml`.

---

## For developers

<details>
<summary>Local run, AI lab mode, tech notes</summary>

```bash
git clone https://github.com/leohsuofnthu/eko-guard.git
cd eko-guard
npm install
npm run dev
```

Open http://127.0.0.1:5173 — map & letters work with no API keys.

**Optional AI polish (your machine only):** copy `.env.example` → `.env`, set `VITE_EXPLAIN_API=1`, then `EXPLAIN_PROVIDER=ollama` or `openai` (see `.env.example`). Restart dev server → letter → **Make the wording simpler**.

| | |
| --- | --- |
| Stack | Vite · React · TypeScript · Tailwind · Leaflet · Turf |
| Production | Static site + rewrites to Estonian GeoServer (`vercel.json`) |
| Tests | `npm run test:retrieval` |
| Data | Metsaregister permits · EELIS nature layers |

</details>
