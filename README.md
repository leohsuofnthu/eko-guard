# EKO-Guard

**A map that helps people spot when a logging permit may clash with protected nature — and draft a letter about it.**

Built for Estonian NGOs and citizens. Open the live demo, or host your own copy (no special servers required for the public app).

| | |
| --- | --- |
| **Try it** | [eko-guard-live.vercel.app](https://eko-guard-live.vercel.app) |
| **Code** | [github.com/leohsuofnthu/eko-guard](https://github.com/leohsuofnthu/eko-guard) |

---

## How it works

Think of four simple steps:

```mermaid
flowchart LR
  A["1 · Official maps\nLogging permits\n+ nature areas"]
  B["2 · Compare\nWhere do they\noverlap?"]
  C["3 · Explain\nPlain language\n+ matching laws"]
  D["4 · Act\nEditable letter\nto the Board"]

  A --> B --> C --> D

  style A fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20
  style B fill:#fff8e1,stroke:#f9a825,color:#5d4037
  style C fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
  style D fill:#fce4ec,stroke:#c62828,color:#880e4f
```

| Step | What you see | What’s going on behind the scenes |
| --- | --- | --- |
| **1. Official maps** | Estonia on the map, permits loading | The app asks government map services for the newest logging notices and nature protection layers |
| **2. Compare** | Red/amber alerts, yellow focus on a plot | It checks whether a permit overlaps birds, peat, Natura, VEP, or other protected areas |
| **3. Explain** | “What we found / Why it matters / What you can do” | It only pulls law snippets that match *that* kind of nature issue (so peat alerts don’t cite bird-only rules) |
| **4. Act** | “Write a letter” you can edit | A ready-made draft you can change before sending — **not legal advice** |

```mermaid
flowchart TB
  subgraph You["You in the browser"]
    Map["Map & alerts"]
    Story["Simple explanation"]
    Letter["Letter draft"]
  end

  subgraph Gov["Estonian open data"]
    Permits["Logging permits\n(Metsaregister)"]
    Nature["Protected nature\n(EELIS)"]
  end

  subgraph Safe["Safety rails"]
    Laws["Built-in law & explainer texts"]
    Gates["Only show matching topics"]
  end

  Permits --> Map
  Nature --> Map
  Map --> Story
  Laws --> Gates --> Story
  Story --> Letter

  Optional["Optional on your own computer:\nAI can make the wording simpler\n(same facts — never invents new laws)"]
  Letter -.-> Optional

  style You fill:#fafafa,stroke:#90a4ae
  style Gov fill:#e8f5e9,stroke:#66bb6a
  style Safe fill:#e3f2fd,stroke:#42a5f5
  style Optional fill:#fff3e0,stroke:#ffb74d,stroke-dasharray: 5 5
```

**What the public website includes:** map, conflict checks, explanations, and letter templates.  
**What stays optional (your laptop only):** AI “make the wording simpler” — needs a local setup; the live site always keeps the safe templates.

---

## What you can do in the app

- See the latest logging permits across Estonia (or zoom to a park / county)
- Spot possible conflicts with birds, peatlands, Natura, VEP, and other protected areas
- Tap an alert → the map flies there and shows why it matters in plain language
- Open a draft letter, edit it, and decide what to send
- Optional: turn on browser notifications when new concerning permits appear

---

## Put it online (easiest path)

You don’t need AI keys or a special database. The live app is just a website that talks to Estonia’s public map services.

### Recommended: Vercel (about 5 minutes)

1. Open **[vercel.com/new](https://vercel.com/new)** (free account is fine).
2. Import the GitHub project **`leohsuofnthu/eko-guard`** (or your fork).
3. Click **Deploy** — leave settings as detected; you don’t need to add secret keys.
4. When it’s done, open the URL Vercel gives you.

That’s it. The project already tells Vercel how to reach the government map services safely.

**How to know it worked**

- The map loads and permits appear  
- Clicking a conflict shows an explanation and **Write a letter**  
- (AI “simpler wording” will *not* appear on the public site — that’s normal)

### Other hosts

| Host | Who it’s for |
| --- | --- |
| **[Render](https://dashboard.render.com)** | Same idea: connect the GitHub repo; the included `render.yaml` sets things up |
| **Any static host** | Ask a developer to build the site and add the same map-service shortcuts listed in `vercel.json` |

---

## Run it on your computer (for trying changes)

You’ll need [Node.js](https://nodejs.org/) (version 20 or newer).

```bash
git clone https://github.com/leohsuofnthu/eko-guard.git
cd eko-guard
npm install
npm run dev
```

Then open **http://127.0.0.1:5173** in your browser.  
No API keys are required for the map and letters.

<details>
<summary><strong>Optional: clearer AI wording on your machine</strong></summary>

This does **not** change the public website. Only your local copy.

1. Copy `.env.example` to `.env`
2. Set `VITE_EXPLAIN_API=1`
3. Choose one:
   - **Local free model:** `EXPLAIN_PROVIDER=ollama` and install [Ollama](https://ollama.com)
   - **Cloud API:** `EXPLAIN_PROVIDER=openai` and put your `OPENAI_API_KEY` in `.env`
4. Restart `npm run dev`, open a conflict → **Write a letter** → **Make the wording simpler**

If AI isn’t running, the normal letter template still works.

</details>

---

## For developers

| Topic | Detail |
| --- | --- |
| Stack | Vite, React, TypeScript, Tailwind, Leaflet, Turf |
| Prod shape | Static `dist/` + `/api/eelis` & `/api/metsaregister` rewrites to GeoServer |
| Lab LLM | Vite middleware `POST /api/explain` · `EXPLAIN_PROVIDER=ollama` \| `openai` |
| Retrieval tests | `npm run test:retrieval` |
| Data | Metsaregister `teatis`; EELIS `kr_linnuala`, `sood`, `kr_vep`, `kr_loodusala`, `kr_kaitseala`, `kr_hoiuala` |

| Public site | Your laptop (lab) |
| --- | --- |
| Map + conflict checks | Same |
| Explanations + letter template | Same |
| AI wording polish | Only if you set the lab flags above |

```bash
npx vercel --prod    # CLI deploy
npm run build        # output in dist/
```
