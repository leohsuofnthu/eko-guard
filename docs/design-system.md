# Design system

One set of sizes, colours and building blocks, so every screen reads the same way. The tokens live in
`src/index.css` (`@theme`); the building blocks in `src/components/ui/`.

## Type

Seven roles. Use the role name, never a pixel size (`text-body`, not `text-[13px]`).

| Role | Class | Size | Use it for |
|---|---|---|---|
| Display | `text-display` | 26 px, Fraunces | One big number per card (the rank) |
| Title | `text-title` | 20 px, Fraunces | Panel titles, tier values ("Above typical") |
| Heading | `text-heading` | 15 px | Control values, card headings |
| Body | `text-body` | 13 px | Main reading text, the suggested next step, buttons |
| Small | `text-small` | 12 px | Lists, inputs, secondary text |
| Caption | `text-caption` | 11 px | Meta lines, notes, help text |
| Label | `eyebrow` | 10.5 px, uppercase, tracked | Section labels ("LOOK-FIRST RANK"); add a colour class |

Weights: `font-semibold` for labels and the lead words of a list line, `font-medium` for values and emphasis, regular
for everything else. Display and title use `font-display` (Fraunces); the rest use Inter.

## Colour

- **Spruce** (`brand-*`): chrome, links, buttons, focus.
- **Fog** (`fog-*`): surfaces and text. `fog-200`/`300` are borders only; `fog-400` and darker pass WCAG AA as text on white.
- **Signals**: ember (high), sun (medium, deadlines), sage (calm). A colour on screen always means something.

## Building blocks

- **`Section`** (`ui/Section.tsx`): a folding panel section. Label, a one-line summary while closed, optional badge,
  chevron. Each viewer's open/closed choice is remembered in their browser (`cumulus.sections`).
- **`SeeMore`**: shows the first few lines of a list and a "Show N more" button.
- **`InfoToggle`**: a quiet underlined line that opens a short explanation in place (disclaimers, method notes).

## Top bar and list

**Top bar:** logo, search and help, nothing else; a data-status note appears only when something is wrong. The area
is found by searching; the time window is a small select on the map, shown only while notice shapes are drawn.

**Right: one list.** No tabs. A switch picks **All risky** or **In protected areas**, each with its count. One Filter
button (icon, with a count badge) opens county, "7 days or less", "No nesting condition", felling types, and, only in
"In protected areas", the protected-area kinds. These are the map's filters too: the pins and shapes always show the
same notices as the list. The area report opens from "Browse by protected area" at the end of the list.

## The map

No mode buttons: zoom decides, like any map app. Zoomed out (below 8.5) the map shows the numbered pins and a quiet
"Zoom in to see every notice" hint; from zoom 9 it shows every notice shape (and loads them then). A selected permit
keeps the shapes. Over the map: only a reset button. No zoom buttons on phones (pinch).
Loading is a small pill at the top, never a modal. Selecting a permit flies one map to it (overview included) and marks
it with a pulsing yellow ring; going back flies out to the chosen area. The selected permit is never hidden by a filter.
Opening a permit turns on the layers behind its rank reasons (`REASON_LAYER`, `layersForRank` in
`config/basemaps.ts`), once per permit. In the rank card a reason with a layer has that layer's colour dot; tapping it
shows or hides the layer. The Map layers list (only while a permit is open; one background, no imagery choice) opens from its button, from "＋ More map layers" under the legend, and from the "More on the map" line in Around this permit. It is an override: nearby activity, nesting, water and shore, old pine and spruce,
green network, trails, buildings. (Roads were removed: they add no points.)

## The permit panel

Always visible: permit title, deadline (with a ?), radius as 1 / 3 / 5 km buttons and look-back (with a ?), a one-line answer to "is it in a protected area?" (red when it is), and a grey box with one
plain sentence about what surrounds the permit (`aroundSummary`) and the suggested next step.
Below that, in folding sections: **Around this permit** (open): short rows, number first, in map colours
(`aroundRows` in `services/aroundPermit.ts`); tapping a row shows only that evidence on the map, and the full sentences
sit under Details. Then **Look-first rank** (open, top 3 reasons, colour dots that toggle layers), **Why the Board
approved it** (closed, loads on open), **What this screen cannot see** (closed).

The map legend (bottom left, permit view) is the same rows, so the panel and the map always use the same words and
colours.

## Help and first run

- **`Hint`** (`ui/Section.tsx`): a small "?" that opens one plain sentence and a glossary link. Used for the words testers
  mixed up: the look-first rank, the deadline, look-back.
- **Tour** (`brand/Tour.tsx`): pointing steps that ring the real element (`data-tour` names) and explain it beside it.
  First visit: a centred welcome card, then the list, the first card, search, the map tabs (`cumulus.tour.done`). First permit opened: the
  protected-area answer, Around this permit, Map layers (`cumulus.tour.permit`). Steps whose element is off screen are
  skipped (the map on a phone). `/?tour=1` replays both.
- **Phones:** one thing at a time, the list first. A floating Map / List button switches between the full-screen list
  (or permit panel) and the full-screen map; opening a permit shows its panel, and the map, when shown, is already at it.
- **First load:** the national notice and protected-area load waits until you zoom in, open a permit, pick a county or turn on alerts
  need it; the list, pins and a permit's own analysis load separately.
- Species records are pink, never green: green read as "safe" in the workshop.
- **Search** (top bar): a notice number opens that permit; a place, county or protected-area name opens the best-ranked
  open notice there (case and Estonian letters ignored). On a phone it has its own row.
- **Follow** (permit panel, under the protected-area line): a star per area with an area report, shared with Browse by
  protected area, plus the area's feed.
- **How to challenge it** (permit panel, closed): four general steps and the days left; marked not legal advice.
- **Map tabs** (top of the map; hidden while a permit is open): **Look first** (numbered pins; zoom in for every notice
  shape), **Pressure** (protected areas with 5%+ under notices since 2018 as circles in two levels, "Heavily cut"
  (20%+, dark red) and "Some cutting" (5–20%, pale orange); hover for name, share and trend, click to zoom in; from the nightly `areas.json`), **Protected
  areas** (outlines by kind, with a legend on wide screens; loads the national data). On a phone the tabs have their own
  row below the map buttons.
- **Cursor:** anything clickable shows a hand (`src/index.css`; Tailwind 4 resets buttons to the arrow, which made the
  permit cards look unclickable). Disabled controls show `not-allowed`.
- **Speed rule:** a shape's bounding box is computed once (`bboxOf` in `contextLayers.ts`, `featureBBox` in
  `spatialEngine.ts`), never per reading. Clicking a permit used to spend about 3 s in `overlapShare` recomputing every
  nearby stand's box for each share.
