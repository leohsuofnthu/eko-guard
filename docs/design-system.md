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

## The left panel

Three folding groups, each with a one-line summary when closed: **Area and time** (open), **Felling types** and
**Protected areas** (closed). English names only; the Estonian name is in the hover title. At least one box in a group
stays ticked. The footer holds the data status, the flagged count, alerts on/off, refresh and help, as icons.
While a permit is open the filters step aside: the panel shows only "Viewing permit …" and a Back button, because the filters would change nothing visible on that permit.

## The map

At most two controls over the map: switch view (Show notices / Overview) and reset. No zoom buttons on phones (pinch).
Loading is a small pill at the top, never a modal. Selecting a permit flies one map to it (overview included) and marks
it with a pulsing yellow ring; going back flies out to the overview. The selected permit is never hidden by a filter.

## The permit panel

Always visible: permit title, deadline, radius and look-back, the two tier cards and the suggested next step.
Below that, in folding sections: **Look-first rank** (open, top 3 reasons), **Evidence** (open, first 4 lines),
**Why the Board approved it** (closed, loads on open), **What this screen cannot see** (closed).
