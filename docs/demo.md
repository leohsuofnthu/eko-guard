# Demo script

**About 6 minutes.** Four questions to Claude, one click to the map. Steps 1 to 4 were checked against the running
MCP on 9 Nov 2026 (step 5 was not read again); numbers move as new notices are approved.

The story: **Claude finds the notices, the map shows the evidence, and both give the same rank.**

## Before you start (2 minutes, once)

Connect Claude to the live server: in claude.ai, Customize, Connectors, Add custom connector (an Owner does this on Team plans), URL
`https://cumulus-mcp.fly.dev/mcp`; in Claude Code, `claude mcp add --transport http cumulus https://cumulus-mcp.fly.dev/mcp`.
Check it first: `cd mcp && npm run smoke -- https://cumulus-mcp.fly.dev/mcp` (every line PASS). The server stops when
idle, so the first question after a quiet spell takes a few seconds longer.

Ask step 2 once before the audience arrives, so the first answer is instant (results are kept for an hour).

**Keep the map and the MCP on the same score version (v5).** The map works the rank out live from its own code. A map
built before 9 Nov 2026 gives extra points to notices inside tiny designated areas (under 10 ha), so a notice such as
50001248703 reads 17 there and 13 in the MCP. The Reiu notices (a 452 ha area) agree either way. Before the demo, open
the notice you plan to click and check that the map shows the same rank as Claude.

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

- Uses `rank_notices` on the stored scores, so it answers from the whole county at once, not one area at a time. The
  database lookup takes about 0.2 s; Claude's own wording takes a few seconds more. Every answer says how many notices
  are not scored yet (today: none).
- Checked on 9 Nov 2026: **798 notices** approved in the 30 days (1,057 ha, 381 of them clear-fellings), all scored.
  The top of the list:
  - **Orajõe küla, Häädemeeste vald**: 2.6 ha thinning inside the Kivikupitsa Natura site, its protected area and a
    bird area. Rank 16.5, about 18 days left to dispute.
  - **Massiaru küla, Häädemeeste vald**: 4.7 ha thinning inside the Laulaste Natura site and protected area. Rank 13.
  - **Eassalu küla, Pärnu linn**: 1.9 ha clear-felling that crosses the nesting season, and the decision text sets no
    nesting-season condition. Rank 13, about 17 days left.
  - **Valgeranna küla, Pärnu linn**: 0.7 ha inside the Valgeranna Natura site and conservation zone. Rank 13, only about
    6 days left.
- Say: "Most of the top of the list is small plots. The rank says where to look first, not how much is being cut." Then
  ask: "Which of these cross the nesting season without a condition?" (`only_missing_nesting_condition`; 138 of the 798
  notices do).
- Click the first notice (50001249207) and compare the map's rank with Claude's, as above.

## 5. What the screen cannot see

> "What can't this screen see?"

- Claude reads the blind-spots resource: protected-species layers that need a login (capercaillie, raptor nests),
  modelled nesting colour instead of real nests, notices that were annulled or challenged later, and that approval is
  not felling.
- Say: "It tells you where to look, not what is legal."

## Things to say, every time

- The rank orders a work list. **It is not a risk measure and not a finding that a notice is unlawful.**
- Calibration is small: 40 known notices from 5 disputes (19 of them unconfirmed candidates) and 48 random notices. Point values are untuned first guesses.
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
