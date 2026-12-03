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

### Round 1 — v1: 6.75

Fresh critic, Awwwards weights. Design 6.5 · Usability 6.5 · Creativity 7.5 ·
Content 7. Most wrong note: "Open the recipe" opened no recipe. Close second:
ticket #2 ticked "sweet and sour sauce" for a kitchen with soy sauce, on a page
promising nothing invented. Wow candidate: the re-rank lift-and-swing.

Fixed for v2, biggest first:
- **Honest matching.** The page's finder now needs every word of a label in
  the ingredient (one direction only), and a product of a food isn't the food
  (garlic ≠ garlic powder, chicken ≠ chicken broth). Lines the PDF parser
  merged are split back into the card's own ingredients. Every ticked line
  says which label matched it ("onions ← onion"). The app's finder still
  matches both directions; that is a product bug to fix in `finder.py`.
- **The sheet is the recipe:** amounts, method, nutrition, a highlighted
  shopping list. Amounts the PDF lost to stray letters ("V tsp") print as "?"
  with a note, never a guess.
- **Phone hero:** two-line headline, labels as one swipeable strip above the
  rail, a small lamp over ticket 1, the ticket inside the first 844 px; the
  Tweak button moved into the header, off the content.
- **Copy:** headline "You already have dinner." The example kitchen now leads
  with Spanish Chickpea Stew (2 to buy) instead of a kids' recipe.
- **The payoff:** tapping a "□ to buy" line puts that label up; at 0 to buy
  the ticket is stamped READY and the lamp brightens.
- **Physics:** paper tucked under its clip, 80 px of swing room so the first
  ticket never clips, entrance slides in opaque from beyond the edge,
  numbers stamp when a ticket lands, not before.
- **Light:** one round pool centred on the bulb (no box edge); night is the
  orange wall burnt dark, not blue-black.
- **Below the hero:** standings as paper strips on the steel pass; marker
  notes on the nutrition label; the docket on a bulldog clip; the closing
  call to action is a strip of tape you write on.
- Tweak panel restyled as a printed ticket and fitted to the screen; ticket
  headers in a dot-matrix printer face; headline leading opened to .9.

### Round 2 — v2: 7.70

Design 7.5 · Usability 7.5 · Creativity 8 · Content 8.5. Most wrong note: the
heat lamp (flat clip-art next to a rendered rail, barely lighting anything,
cord crossing text at 360–1024). Wow candidate: the lift-and-swing re-rank.

Fixed for v3:
- **The lamp:** enamel shade with a chrome rim and a warm bulb, a cone of
  light on the wall behind ticket No. 01, the closest ticket warmed. The
  cord is masked so it only shows below the header (below the labels on a
  phone): it never crosses text.
- **Staging:** tickets drop onto their hooks from behind the rail, staggered,
  and swing to rest; the lamp switches on last. READY has its own space in
  the count row, thunks down, kicks the ticket, and the lamp flares.
- **Phone:** labels in two swipeable rows with Add first, the rail count in
  the kitchen header, smaller poster; ticket 1 and its first "to buy" line
  are inside the first 844 px.
- **Stations:** the standings are even paper strips on the steel pass; the
  nutrition label is the back of ticket No. 01, hanging from its own clip
  (margin notes move inline on phones); the page ends on the rail at night,
  with the three promises stamped.
- Highlighter redder than the wall and multiplied, so it reads as ink; the
  sheet uses the same highlighter, hugging the words. Tweak panel shows
  version names only, no scores, no fade.

### Round 3 — v3: 7.75

Design 7.5 · Usability 8 · Creativity 8 · Content 7.5. Most wrong note: the
cold grey standings band right after the hero, where the concept stopped
being the page. Verdict: "a strong hero on a 7 page".

Fixed for v4:
- **One wall through a service.** Sections lost their own fills; the page is
  one wall that runs from day (heat orange) at the top to night at the
  close. Order: hero, standings, sources (day), nutrition (dusk), close (night).
- **Standings are the same rail, zoomed out:** every recipe a stub on a hook,
  ingredients printed as squares, four to a rail (three, then two, narrower).
- **The docket hangs from the rail**; the "why" is a marker note.
- **The close is the rail at night** with your own top three still hanging,
  No. 01 under the one lamp still on; footer carries credits and links only
  (the promises are stamped once).
- **Light:** the lamp switches on with a flicker right after the last ticket
  lands; ticket No. 01 is warmed; after READY the lamp stays brighter.
- **Calmer tickets:** only the closest ticket's "to buy" lines carry the
  marker (hugging the words); other tickets mark them with a red box.
- **Fixes:** ticket No. 01 sat 18 px low because its class `top` also matched
  the header's `.top` rule (renamed `lead1`); kcal printed as "a serving"
  with the card's own size beside it; label strip no longer clipped at 768;
  both "to buy" lines of ticket 1 in the phone's first screen.

### Round 4 — v4: 7.15

Design 7 · Usability 6.5 · Creativity 8 · Content 8. A different critic and a
lower score (critics vary by about ±0.7), but it found a real regression: the
phone page scrolled sideways by 21 px (the short rails above the docket and
the nutrition label overhung the viewport; `overflow-x: clip` on `body` alone
doesn't stop the document scrolling). Most wrong note: a dead band and a hard
colour seam under the hero, then template blocks on a gradient.

Fixed for v5:
- `html` clips horizontally; the short rails sit inside the content box on
  phones. Document width now equals the viewport at 390.
- Grain and wall run behind the whole page as one element; the hero no
  longer has its own height, so no band or seam under it.
- Section clock tags (18:30 → 23:40) make "service running late" legible.
- "The whole rail": every recipe on the rail as a small stub, seven to a rail
  (five, then three, narrower); the ordering rules are masking-tape notes.
- Last orders: the close is centred, No. 01 in the middle under the one lamp,
  footer on the same night wall, an honest line that Cooker is in preview.
- Phone: every label visible (wrapped, smaller tape), a whole lamp with a
  short cord, the lead below the rail.
- After READY the lamp stays visibly hotter; the recipe sheet has a torn
  ticket edge and a printed header; the typo hint knows when the suggestion
  is already up and offers to take the misspelling down.

### Round 5 — v5: 7.45

Design 7 · Usability 7.5 · Creativity 8 · Content 8. Most wrong note: "the
whole rail" was a ragged card grid (squares wrapping) and 2,000 px of stubs
on a phone. The critic named the gap to 9 as materials and light ("a
photographed pass, not a vector one") and one continuous camera.

Fixed for v6:
- Whole rail: each stub has one meter (share of the card you have) and a
  fixed title box, so stubs line up; on phones it is one long rail you swipe.
- Ticket titles reserve two lines, so the "to buy" counts share a baseline.
- The wall has faint glazed tiles and stronger grain; the lamp is mounted to
  a ceiling canopy where its cord is clear of the header.
- Evening runs through darker orange, not rust; the dusk headline is cream.
- Last orders: tag and headline first, then your three under the lamp, then
  the label you put up on the rail. "28 of 30, 2 use nothing you have" in
  the rail count.
- Phone: a one-line instruction under the headline, five labels plus
  "+6 more", tweak panel as a bottom sheet.
- After READY, ticket No. 01 stays warm-tinted with a glow; stamp in true red.
- Suggestions look like loose tape; with your own kitchen they're everyday
  staples, not the example's two missing items.

### Round 6 — v6: 7.80 (best so far)

Design 7.5 · Usability 7.5 · Creativity 8.5 · Content 8.5. Most wrong note:
the ordering rules as three equal taped cards, a stock feature grid.

Fixed for v7:
- **Rules acted out:** each rule is handwritten under the stub where it
  actually decides the order ("fewest to buy goes first" on No. 01, "tied
  at 5: more of yours wins", "still tied: A to Z"), computed from the live
  ranking; the rules stay as a list for screen readers.
- **Nutrition:** the right-hand feature stack is gone; its claims are
  handwritten notes on the back of ticket No. 01, which is larger.
- **Night as light, not hue:** the orange wall stays orange while the ambient
  light drops; the docket, the nutrition ticket and last orders each sit in
  their own lamp pool. Tile grout is visible.
- **Logotype:** the name printed on a small ticket hanging from a hook.
- Fixes: a blank line on ticket 03 (hidden match notes wrapped; removed
  from tickets); "+N more" now follows the labels and phones show the newest
  five; status line reworded ("28 on the rail · 2 left off") and moved next
  to the arrows, clear of the beam; sheet header on two lines on phones;
  closing input reads as empty tape with a solid button; versions moved to
  the bottom of the tweak panel; pools clipped so phones never scroll
  sideways.

### Round 7 — v7: 7.60

Design 7.5 · Usability 7 · Creativity 8.5 · Content 8. Regressions of my
own: the darkening gradient put near-black text on mid-brown in the sources
section (2.2:1), and removing the nutrition feature column moved the label
under fixed-position arrows, so "nobody measured these" pointed at Fat and
Fiber. Most wrong note: that misdirected honesty annotation.

Fixed for v8:
- Night falls by section, not by page percentage: the standings and the
  docket stay on the day wall (dark text on orange), darkness ramps in at
  the top of the nutrition section, last orders is night. No text sits on a
  mid-tone.
- The label's notes are placed in JS beside the row they describe
  (Calories; the Sodium/Sugars gap; the source line), outside the label so
  its torn-edge mask can't clip them; on phones they sit inline under each
  row.
- Lamps hang over the docket and the nutrition ticket; paper gets a warm
  falloff; the hero cone is brighter in daylight.
- Phone overview: 28 mini stubs four to a rail inside the gutter, rule notes
  beneath. READY scrolls into view on phones. "Tab finishes a word" only
  with a fine pointer. Nav shown from 768. Opaque ticket drops. Status line:
  "2 use nothing you have". Warm scrim behind the recipe sheet.

### Round 8 — v8: 7.45

Design 7 · Usability 7.5 · Creativity 8 · Content 8. Most wrong note: the
lamp broke its own physics (no cord on phones and at 768; sitting on the rail
in the lower sections). Also: the wall read as graph paper; the phone
overview was unreadable (9 px titles cut mid-phrase); last-orders side
tickets grey; the payoff faded once settled.

Fixed for v9:
- Every lamp hangs on a cord from a ceiling track (or a ceiling cup when the
  cord is clear of the header), at every width and in every section, and
  never touches its rail.
- Tiles get per-tile tone (a 4×4 glaze pattern) over recessed grout.
- Phone overview: two columns, full titles (two lines max), the top twelve
  with "16 more down the rail".
- Last orders: side tickets are cream paper falling into shadow; the button
  is a strip of tape.
- The payoff stays: the status line counts "1 ready", and the READY ticket's
  action becomes "Cook it: open the recipe".
- Status line: "28 on the rail · 2 left off (nothing you have)" on one line;
  arrows only from 1100 up. Notes on the phone label stay handwritten.

### Round 9 — v9: 7.65. Stopped.

Design 7.5 · Usability 7.5 · Creativity 8 · Content 8. Most wrong note: lamps
below the hero still drawn differently from the hero lamp. Final pass after
the round (not re-scored): every lamp hangs on a visible cord from its track;
the status line reads "28 recipes" (plus "1 ready to cook" after a payoff) on
a backing so it stays legible in the lamp beam and at night; rail arrows hide
when there is nothing to page.

**Stopping rule met:** v7 7.60, v8 7.45, v9 7.65 are three rounds in a row
that didn't beat v6's 7.80. Scores across nine rounds: 6.75, 7.70, 7.75,
7.15, 7.45, 7.80, 7.60, 7.45, 7.65. Different critics move a version by about
±0.4, so v3–v9 are one plateau at roughly 7.6 (Honorable Mention borderline).

### What stands between this and 9 (consistent across critics)

1. **Light and material.** Every critic from round 4 on named it: a
   photographed pass, not a vector one. Real light falloff on tile and paper,
   moving shadows from swinging tickets, glazed tile. CSS gradients won't
   reach it; it needs either generated/photographed plates (no image-model
   key in this environment) or a WebGL scene.
2. **One continuous camera.** The hero rail should pull back into the whole
   rail and travel on through the docket and the night as one scroll-driven
   scene, with lights going off bank by bank. Today they are sections.
3. **Owned type.** Anton, Work Sans, Space Mono and a marker face are stock;
   a custom ticket-printer face or a tuned display face would help.
4. **Matching gaps visible in the demo:** "chili powder" doesn't cover
   "ground red chili pepper"; the backend finder still matches both
   directions ("soy sauce" ↔ "sweet and sour sauce") — fix in `finder.py`.

What every critic called a "wow": the re-rank (a ticket lifting and swinging
over another into No 01) and the READY payoff (stamp, kick, lamp flare).

### Data issues found (fix at the source)

- PDF-merged ingredient lines in `team-nutrition-recipes.json` (e.g. "Frozen
  chopped spinach, thawed, drained eggs, beaten"), split on this page only.
- Fraction glyphs lost to letters in quantities and methods ("V tsp", "2 L
  cups"); the page shows "?" with a note.
- Stopwords "sweet"/"sour" strip "sweet and sour sauce" to "sauce".

## Second run (owner asked to continue): aiming for 8+

### Round 10 — v10, the WebGL wall: 7.50

The wall is a fragment shader on one fixed canvas: glazed tiles in page
space with bevel normals and recessed grout, per-tile tone, each lamp a light
with falloff and glaze specular, and every paper object in view casting a
soft shadow away from its nearest lamp (tickets' shadows move as they
swing). Falls back to the CSS wall without WebGL. Full-page captures can't
see a fixed canvas below the first screen, so captures now scroll and stitch
(`stitch.cjs`). Critic: Design 7.5 · Usability 7 · Creativity 8 · Content 8.
Most wrong note: tiles switching off in random clumps that read as a render
glitch, and at 390 dark text on dark tiles in Sources. "Fix 1–7 and this is
8.5+."

Fixed for v11: night as an ordered row-by-row sweep with a soft front,
placed between the end of Sources and the nutrition headline; no black first
frame (the CSS wall stays until the shader has drawn); no shadows from
tickets still above the rail; daylight wall darker away from the lamps so the
pools read; one lamp rig (a short ceiling track) everywhere; READY tickets
shorter so "Cook it" stays above the fold; touch wording on phones; one
paper-tag style for the status chip; six stubs to a rail with larger type and
a coarser meter; rule notes larger with a bracket spanning the two stubs they
decide between; nutrition at the top of the recipe sheet; phone labels as one
swipeable strip; versions near the top of the tweak panel; footer as
"kitchen closed". Plus the camera: leaving the hero, the rail eases back
(scale and lift), and the stubs drop onto their hooks in a cascade.

## Third run: chasing 8 (v12 to v15)

The tweak panel is the owner's tool, so critics were told to ignore it. Captures switched to real-time stills and scroll-stitched pages, so the WebGL wall shows as a visitor sees it.

| Version | Score | What changed |
|---|---|---|
| v12 | 7.60 | Label-maker rail chip, phone first screen, "N of 30" count |
| v13 | 7.80 | Glazed tile shader (no per-pixel grain), bevel speculars, staggered lights-off, richer lamp, soft cone |
| v14 | 7.65 | Lights go off furthest from the lamps first, empty state, rail end-cap clear of the headline, phone kitchen folds to 5 + more |
| v15 | 7.30 | Darker wall, smooth falloff, calm glaze under copy, top-twelve rail, "Kitchen closed" ending |

What the critics keep asking for, beyond fixes:
- a wall material that reads as ceramic at 1:1 (crisp specular, crazing), not soft vinyl; v15's darker, pillowed tile went the wrong way
- a cinematic scroll: lamps switching off one by one, ticket No 01 carried down and flipped for the nutrition beat
- a quieter hero left column (fewer labels, scattered on the tile)

Scores move about 0.3 between critics on the same kind of change, so single-round deltas are noise. Best remains v13 and v6 at 7.80.

## Fourth run: the three larger changes (v16 to v19)

Asked for: a ceramic wall, a scroll that plays as one evening, and a quieter hero.

| Version | Score | What changed |
|---|---|---|
| v16 | 7.80 | Crazed glaze, lamps warm the paper, each scene's lamp flickers off as it scrolls away, ticket No 01 turns over for the nutrition back, a service clock 18:00 to 23:58, six labels + more |
| v17 | 7.75 | Shadows locked to paper, house lights dim with scroll, stronger key light, clock top-right, "28 of 30" explained, legend by the meters, ready ticket settles |
| v18 | 7.80 | Evening dims in a long page gradient, the rail scene gets a lamp, one clock at the close, tapped lines stay put; Design reached 8.0 |
| v19 | 7.75 | Dark first frame, clock steps aside, newest label always visible, clearer typo message, phone ticket bar with the clock, end-of-service tally |

Creativity moved from 8 to 8.5 with the evening sequence and has held there. Design and Usability trade places round to round around 7.5 to 8. Still asked for, beyond fixes: the middle scenes (delivery, nutrition) staged as objects rather than heading-plus-paragraph; a light theme dark enough that each lamp owns a pool (critics keep preferring the night theme); a recipe sheet that is paper, not a drawer; a display face and hand of its own.

## Fifth run: the four critic asks (v20)

| Version | Score | What changed |
|---|---|---|
| v20 | 7.75 | Dusk default wall (low house light, cone-shaped lamp pools, cream text); delivery and nutrition staged beside their objects; recipe sheet pulled down as a hanging ticket; Big Shoulders Stencil display, Bricolage Grotesque condensed titles, Caveat Brush hand in mixed case |

Design 7.5, Usability 7.5, Creativity 8.5, Content 8. The critic now names the wall material as the weakest thing on the page ("everything placed on the wall is better crafted than the wall"): crazing too faint to see, a diffuse wash rather than a cone, grout glints behind the hero's text, a hotspot on bare tile in the empty state. Eleven rounds since v6 have landed between 7.3 and 7.8.

## Final

v20 kept as the final page. The tweak panel (versions, colours, fonts, sizes) was the owner's tool during the rounds and is removed: no button, no panel, no stored tweak settings; the page runs on the v20 defaults (dusk wall, stencil display, Bricolage titles, Caveat Brush hand).

## Product pass (December 2026, branch `buttons`)

Added or changed:
- **Calls to action:** one into the Finder ("See all N, ranked for my kitchen →"), plus the quiet-then-solid nav button.
- **Controls:** two tiers, a torn-edge orange slab and a mono link.
- **Headings:** Fraunces.
- **"How the rail ranks":** a mini rail on an example kitchen, with Any/Most tabs, tie-break notes, a Finder ticket and a to-buy slip, replacing the full stub list.
- **Delivery docket:** counts up the database totals.
- **Receipt:** itemised.
- **Check:** a desktop browser check (`port/check-home.cjs`).

Critic round (desktop only): **7.25**. Design 7.5, Usability 6.5, Creativity 8, Content 7. It reads as a product above the fold, and the identity is fully kept. Top problems:
1. The ranking demo's payoff (READY, the rules, the slip) sits below the 900px fold. Autoplay also starts at page load, so a visitor who scrolls down arrives mid-script and can miss the Most switch.
2. With no measured nutrition in the database, the 21:10 scene spotlights "Calories —" and six "not measured" rows. Tickets and the recipe sheet also spend space on empty nutrition.
3. The inactive tab reads as disabled.
