# Landing page: the Pass — design log

## Brief

The owner asked for an award-level landing page for Cooker, iterated until a
fresh critic scores it 9.0 or more (Awwwards weights: Design 40%, Usability
30%, Creativity 20%, Content 10%; no criterion below 8.5), published as a
link with a tweak panel that changes the UI.

The earlier redesign on `landing-redesign` (Larder: paper, Fraunces, bottle
green, tomato) ran six critique rounds and plateaued at 6.6–7.7. Its last
critic named what was missing: one memorable moment, a first screen that
holds everything, live typography, no page jumps when you tick something,
and sections below the hero as ambitious as the hero.

Product truth comes from `PRODUCT.md` on `landing-redesign` (owner-confirmed):
users are home cooks, beginners and students, and people who choose food by
nutrition; recipes rank by how little you'd need to buy; nutrition is never
invented; no accounts, no tracking (current behaviour); voice plain and
specific ("Cook from what you have", "No panel means nobody measured it").
The `PRODUCT.md` on this branch is shorter; the two should be merged.

## The page is a working preview

Nothing on the page is invented. It carries the 30 USDA Team Nutrition
recipes that ship in the repo (`backend/recipes/data/team-nutrition-recipes.json`,
public domain), exported through the real backend (import, then each
ingredient line's finder tokens), and a JavaScript port of
`backend/recipes/finder.py` and `matching.py`: same tokenizer, stopwords,
plural folding, `terms_touch`, and ranking (fewest to buy, then the larger
share covered, then name). Checked against the Python finder on three
pantries: identical order and identical missing lists.

Nutrition shown is the panel printed on each USDA card (kcal, protein,
carbohydrate, fat, fiber per serving). Sodium and sugars aren't printed, and
the page says so. Quantities aren't shown: the card text has OCR glyphs in
place of fractions ("V tsp", "2 L cups"), so the sheet links to the original
card instead.

## Directions explored (rendered side by side, `directions/`)

| | Direction | Idea | Verdict |
|---|---|---|---|
| A | The Pass | A working kitchen's pass: recipes are paper tickets on a chrome rail, closest first; your kitchen is masking-tape labels; Cooker's own heat orange is the wall, a heat lamp hangs over the closest ticket. | **Chosen.** The object is the product: a ranked rail with what's missing printed on each ticket. It is Cooker's own system (heat, ink, Anton, Work Sans from `master`), scales to any recipe because it's text on paper, and has a motion signature no other direction has. |
| B | Mise en place | Top-down marble counter; ingredients in bowls; empty dashed bowls for what to buy. | Elegant, but every ingredient needs a drawing (153 names in 30 recipes), and bowls can't be read like a list. |
| C | The book falls open | Larder evolved: a 3D cookbook that opens at the closest recipe, thumb tabs as the ranking. | The cream-serif-green look plateaued at 7.7 and is today's most common machine-made look. |

## System

Tokens live at the top of `site/app.css`.

- **Colour:** wall `--heat #ff7a1f` (Cooker's brand), ink `#050f16`, secondary
  text on the wall `#3a1a06` (6:1), thermal paper `#fdfcf8`, print `#0d1114`,
  highlighter = heat, masking tape `#ecdcb4`, chrome `#f7f8f9 / #b9c0c6 / #7c858d`.
  Night (dark theme, or Wall: Night): wall `#10151a`, text `#f5efe6`, lamp
  glow `rgba(255,150,70,.34)`.
- **Type:** Anton (Cooker's display) for the poster, ticket titles and
  section heads; Work Sans for reading; Space Mono only where a printer
  prints (tickets, labels, dockets); Permanent Marker for tape labels.
  The poster sizes itself so "COOK FROM" (4.26 em of Anton) fills its column.
- **Space:** 8 px base, bands `clamp(72px, 10vw, 152px)`, gutters
  `max(5vw, 16px)`, content max 1440.
- **Shape:** paper has no radius; tickets and labels have zigzag torn edges;
  tape ends are torn; buttons are square (Cooker's `Button`).
- **Elevation:** one warm shadow `--shadow` cast down the wall by the lamp.

## Motion (Disney principles)

| Moment | Principles |
|---|---|
| Tickets come in along the rail, one after another, and swing as they stop | slow in / slow out (minimum-jerk clip travel), follow-through (a physical pendulum driven by the clip's acceleration), overlapping action (85 ms stagger) |
| Re-rank: a ticket moving up is lifted and carried over the others; one moving down slides behind | staging, arcs, follow-through |
| A ticket's count changes: the figure rolls, the ticket is re-pinned with a flick | secondary action, timing |
| Throwing the rail (drag or scroll) makes every ticket swing with its inertia; brushing a ticket with the cursor nudges it | secondary action, exaggeration (kept small) |
| A label sticks (lift, slap, settle) and peels (corner lifts, then pulls away in an arc) | anticipation, squash and stretch, arcs |
| A new "to buy" line gets the highlighter drawn across it | straight-ahead action |
Reduced motion (or Motion: None in the tweaks) places everything without movement.

## Tweak panel

Versions (with each version's critic score), wall (auto, heat, tomato,
mustard, mint, night), highlighter, headline face, ticket print (Space Mono
or dot matrix), label hand, motion (full, calm, none), type scale, spacing,
swing, lamps, grain, column guides, reset, example kitchen. Saved per viewer
in localStorage.

## Rounds

(Scores and fixes are logged below as each round finishes.)
