# Demo script

**About 6 minutes.** Four questions to Claude, one click to the map. Every answer below was checked against the
running MCP on 8 Nov 2026; numbers move as new notices are approved.

The story: **Claude finds the notices, the map shows the evidence, and both give the same rank.**

## Before you start (5 minutes, once)

```powershell
npm ci                                   # repo root
cd mcp; npm ci; npm run build
node dist/server.cjs                     # leave open; add DATABASE_URL first for step 4
# second window
npm run smoke                            # every line PASS
claude mcp add --transport http cumulus http://localhost:8787/mcp
```

Ask step 2 once before the audience arrives, so the first answer is instant (results are kept for an hour).

## 1. From a news story to notice numbers

> "Which clear-fellings were approved in the Reiu compensation area in January 2024?"

- Claude finds the area by name (`find_protected_area`, or `area_name` on the search) and searches **inside its
  boundary**: Reiu hüvitusala, 452 ha.
- Back in under a second: **12 clear-fellings** that month (22 notices, 34 ha in all), the three known Reiu notices
  first (50000678409, 50000678441, 50000678417), each with a link to the map.
- Say: "OpenStreetMap does not know compensation areas; the protected-area register does, so we search inside the real
  boundary. These are candidates; you still check them against the story."

## 2. Why does this one rank high?

> "Assess notice 50000678441. Why does it rank where it does? Give me the map link."

- Sensitivity **high**: the notice overlaps the Reiu compensation area.
- Look-first rank **14.5**, with its reasons:
  - Sensitive place +6
  - Inside a designated area +1.5
  - Clear-felling +1
  - Area already cut +6: 22% of Reiu hüvitusala under notices since 2018, 5% in the 6 months before approval,
    12 notices in 90 days
- Suggested action: "Read the notice and the Board's reason; check the habitat overlap. Reiu hüvitusala is already
  dense with notices, even where pressure reads typical."
- **Click the link.** The map opens the same notice with the same rank card. Say: "One scoring core: the map, Claude
  and the stored scores use the same code."

## 3. What is new this week, and what first?

> "Scan the Luitemaa nature reserve for notices approved in the last 60 days. Which should I look at first?"

- About 4 s. **11 notices** inside the reserve (11,243 ha). The top ones are inside the reserve, the Luitemaa bird
  area and the Natura 2000 site at once (rank 10.5 to 12), with the days left to dispute.
- Say: "It is a work list: what to read first. The dispute window is assumed to be 30 days, so check the real deadline
  in the decision."

## 4. A county work list (needs the national copy)

> "What should I look at first in Pärnu county from the last 30 days?"

- Uses `rank_notices` on the stored scores, so it answers from the whole county at once, not one area at a time.
- Filled in after the local copy is scored (see `ingest/README.md`). Every answer says how many notices are not
  scored yet.

## 5. What the screen cannot see

> "What can't this screen see?"

- Claude reads the blind-spots resource: protected-species layers that need a login (capercaillie, raptor nests),
  modelled nesting colour instead of real nests, notices that were annulled or challenged later, and that approval is
  not felling.
- Say: "It tells you where to look, not what is legal."

## Things to say, every time

- The rank orders a work list. **It is not a risk measure and not a finding that a notice is unlawful.**
- Calibration is small: 20 known notices from 3 disputes and 48 random notices. Point values are untuned first guesses.
- A layer that fails to load is reported as "not measured", never as "none".

## Wordings that go wrong

| Avoid | Why | Ask instead |
| --- | --- | --- |
| "near Reiu" | Finds Reiu village, 25 km from the case | "in the Reiu compensation area" |
| "around Pärnu" | Means the town: one notice | A rural parish ("Häädemeeste vald") or a protected area |
| "Ikla, November 2020" | Ikla is more than 10 km from that notice | "Kabli, November 2020" |
| "is this permit illegal?" | The screen cannot say | "what should I check first?" |

The Ikla court case (50000436647) ranks only 3.5: 100% old pine and a sea-shore zone, but no protected-area overlap.
That is the honest result, and a good moment to show what the rank does and does not capture.
