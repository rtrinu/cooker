# Homepage product pass: design

Branch: `buttons`. Surface: the homepage at `/` (`frontend/src/pages/HomePage.tsx`, the "kitchen pass" landing page).

## Why

The owner's read: visitors don't click through to the Finder, and the page feels like a concept piece rather than a product. Every critic round agreed: the call to action is weak, buttons and tabs are quiet, and the middle sections repeat a template. The fix must make the page read as a product without giving up its world (the WebGL tile wall, ticket rail, lamps, evening scroll). A first plan that added SaaS-style cards and a stat band scored lower than today (7.65) because it lost identity. A second plan, built from kitchen objects, scored 7.8 and kept identity. This design is that second plan plus the critic's fixes.

Visual reference (with the old stencil headings; see Typography): the approved mock, `https://claude.ai/artifact/9ozRWwo5E7YLfgStmEaW4Y` (source in the session scratchpad, not in the repo; this document is the spec, the mock is the look).

## Goals

1. One obvious path into the Finder, repeated at the top and the end of the page.
2. Buttons and tabs that are unmistakably controls.
3. A "how it works" section that shows ranking happening, built from kitchen objects.
4. Real figures from the API, presented as counting up.
5. Everything kept from today: the WebGL wall, hero rail with pendulum physics, lamps switching off, the service clock, the 21:10 ticket flip, "Kitchen closed. 23:58", the end-of-service receipt, the recipe sheet.

## Non-goals

- No FAQ.
- No changes to the Finder, Recipes or Data pages, or to the backend.
- No new nutrition section; the 21:10 ticket flip stays the only nutrition scene.
- No change to the hero headline, lede, kitchen labels, or ticket design beyond what is listed below.

## Anti-goals (fails even if it works)

- Any rounded SaaS card, dark stat band, green pill, or generic feature grid. Every new element is a kitchen object: ticket, tape, stamp, docket, slip, receipt, chrome.
- Any number on the page that disagrees with another number on the page, or with the API.
- Any panel showing a ranking that doesn't match the rail beside it.
- A control that changes nothing visible.
- Overlaps or sideways scroll at any desktop width.

## Constraints

- **Source of truth (approach 1, chosen).** The homepage's script and stylesheet are generated from the design source:
  - Script: `docs/design/landing-2026-11-30/site/app.js` + `wall.js` → `frontend/src/landing/engine.js`, via `docs/design/landing-2026-11-30/port/make_engine.py`.
  - Styles: `docs/design/landing-2026-11-30/site/app.css` → `frontend/src/landing/landing.css`, via `port/scope-css.cjs`.
  - Markup: `frontend/src/landing/markup.html` is edited directly (it was extracted once; there is no generator for it).
  - App-only styles: `frontend/src/landing/host.css`.
  - Steps are in `docs/design/landing-2026-11-30/port/README.md`. New behaviour goes into the design source (or into `make_engine.py` substitutions when it is API-specific), then regenerate. Never hand-edit `engine.js` or `landing.css`.
- **Data.** All recipe facts come from the API through `frontend/src/landing/data.ts`: the finder endpoint (`/api/recipes/finder`, modes `any` and `most`), the recipe list, `/api/stats`, and ingredients. Nothing is hard-coded except the example kitchen's labels and the choice of four example recipes.
- **CI.** `npm run lint`, `typecheck`, `test`, and `build` must pass. The new code must not add dead-code findings to `npx fallow dead-code`.
- **Accessibility and motion.** Under `prefers-reduced-motion`, nothing autoplays, counters show their final value, and tickets move without swinging. Every control is reachable by keyboard with visible focus, and is at least 44px tall. Re-ranks are announced in the existing live region.
- **Widths.** Desktop only for this pass (owner's decision): must hold at 1024, 1280, 1440 and 1920. Phone and tablet layouts are deferred to a later pass; at narrow widths nothing may crash or scroll sideways, but no phone design work is done now.

## Approaches considered

1. **Extend the design source and regenerate (chosen).** One source of truth. The mini rail reuses the real ticket physics, and shares state with the page.
2. React components beside the engine-owned root. More idiomatic for the app, but two owners of one page, duplicated physics, and fiddly syncing.
3. Hand-edit the generated `engine.js`. Fastest now; loses regeneration, so every later design change becomes hand surgery.

## The design, as decided

### Controls: two tiers

- **Primary:** an orange slab with a torn print edge along the bottom, Work Sans 700, at least 48px tall (62px for the hero and last-orders versions). It lifts slightly on hover, and has a visible focus ring.
- **Secondary:** a mono (Space Mono) underlined uppercase link, like today's "Open the recipe →".
- Everything else is re-skinned to one of these two, or is a tape label:
  - "Copy the shopping list" in the recipe sheet becomes a secondary link.
  - "Put it up ↑" stays tape, since it is a label being put up.
- No green anywhere. "Ready" is always the red READY stamp.

### Top bar

- Add "Open the Finder" to the nav as a primary button.
- To keep one loud thing per screen: while the hero button is in view, the nav button is shown in its quiet form (cream outline); it becomes the full orange slab once the hero button scrolls out.
- The nav links are "How the rail ranks" (anchor), Recipes, and Data.

### Hero

- One primary button under the kitchen labels: "See all {N}, ranked for my kitchen →". {N} is the live number of recipes on the rail (today 28), updated as labels change.
- When N is 0, the button reads "Open the Finder →".
- The button links to `/finder?ingredients=<labels>`, through the app's router.
- No secondary button beside it.
- Keep the "Closest first · N of 30 recipes" plate, the rail arrows, and the third ticket bleeding off the edge.
- The headline stays at 2 lines at 1440.
- The hero must end before the next section: no hero ticket may overlap the "How the rail ranks" heading.

### "How the rail ranks" (18:30)

This replaces today's "The whole rail" scene entirely. **Owner's decision: the full stub list of every recipe (`#tally`, `renderTally`, "N more down the rail", and its CSS) is dropped from the homepage.** The hero rail, which scrolls through every recipe with its arrows, and the Finder button cover seeing them all. Remove the code rather than hiding it, so the dead-code check stays clean. Anything else that read `#tally` (the camera's stub-drop observer, the close's top three) must keep working from `hits`. Keep the section's heading, a one-line lede and its time tag.

- **Tabs: two different needs, and the page must make the difference obvious** (owner's decision).
  - **Any of my ingredients:** "I've put up everything I have; show me lots of recipes I could make from it." It ranks by fewest things to buy, then the share of the recipe you have. It is the default.
  - **Most of my ingredients:** "I want one recipe that uses as many of my ingredients as possible." It ranks by how many of your labels the recipe uses, then fewest to buy. This matches the finder's `most` mode in `backend/recipes/finder.py`.
  - The tabs are tape labels. The selected tab is orange-filled with a grease-pencil underline and a slight tilt (owner's decision).
  - A grease-pencil line under the tabs states the selected need in those plain words, e.g. "lots of recipes from what you have, fewest to buy first" and "one recipe that uses up as much of your kitchen as possible".
  - Switching must visibly re-order the mini rail, with a different ticket taking No 01 in each mode. The example kitchen and recipes are chosen so that it does.
  - The autoplay loop switches tab once by itself, so a visitor who only watches still sees both needs.
  - The selected tab carries to the Finder: the hero and last-orders buttons add `&mode=most` when "Most" is selected.
- **Example kitchen, marked as such:** a pencil-written label reads "Example kitchen" next to the demo's own tape labels and its "+ Add" field.
- **Mini rail:** four stub tickets on a chrome rail, using the same pendulum physics as the hero rail.
  - Each stub shows its rank number, title, a have/buy meter and "N to buy".
  - The recipes are four real recipes, ranked by the finder endpoint (`any` or `most`) with the example labels, and filtered to those four slugs. Counts are therefore real.
  - Before the loop starts, fetch every step's ranking so the animation never waits.
- **Autoplay script:** with the example labels, in "Any" mode, a label is written in letter by letter, and a ticket lifts and slides over the others into its new slot and swings. More labels go up, then one is peeled off. It then switches to "Most" once, so a different ticket takes No 01, and back. The loop must end on a ticket reaching 0 to buy and the red READY stamp landing, then reset.
- **Taking over:** autoplay stops for good on the first pointer, focus or key interaction inside the section. From then on the user can add and remove labels in the demo, and switch tabs; each change re-ranks the four.
- **Tie-break notes:** the three rules for the selected tab (see Settled after review) are handwritten under the rail. After each re-rank, a pencil bracket moves to join the pair of tickets that a rule actually decided between. A rule with no pair this round is shown faded.
- **Beside the rail:**
  - **The Finder ticket:** a paper ticket listing the four in their current order with ✓ (have) and □ (to buy) chips for No 01, plus the caption "the whole rail, as a list you can page through".
  - **The "to buy" slip:** the current No 01's missing items, plus the caption "only what's missing, ready to copy".
  - Both reprint (a short paper-feed motion) every time the rail settles, driven by the same state as the rail. They may never show a different order or list.
- **Handwriting budget:** in this section, only the "Example kitchen" label, the tab-meaning line, the tie-break notes and the two captions are handwritten. No other handwritten copy.

### "Where the recipes come from" (19:45)

This replaces "Recipes with a paper trail" as the heading. The scene stays staged: the delivery docket hangs from a rail under its lamp, as today, with the heading in its own column.

- The docket gains a figures row: the number of recipes and the number of ingredients in the database (owner's decision), from `/api/stats` (`recipes` and `ingredients_total`), printed large in the stencil face.
- **Owner's choice, against the critic:** each figure counts up from 0 over about 2 seconds with ease-out, once, when the docket comes into view. Under reduced motion, the final value is shown.
- The row "Every card: linked to its original, licence recorded" replaces a third number, so the same 30 is not counted twice.

### 21:10 nutrition scene

Unchanged, except its heading becomes plain-first: the time tag stays, and "Only numbers someone measured." stays as the heading (it is already plain).

### Last orders (23:40) and the close

- Keep the "Write one…" input, the "Put it up ↑" tape and the 3-ticket rail.
- Under them, the same primary button as the hero: "See all {N}, ranked for my kitchen →". It carries the user's labels, including any just written here, to the Finder.
- The end-of-service receipt itemises:
  - labels up;
  - tickets on the rail;
  - items on No 01's shopping list;
  - accounts made 0;
  - numbers invented 0.
  
  All are live values. It replaces any separate "what you get" list. The "No account · No tracking · No invented numbers" stamps stay.

### Section headings

Plain first, kitchen second. The time tag (LED chip) stays above each heading, and the headings say what the section is:
- "How the rail ranks"
- "Where the recipes come from"
- "Only numbers someone measured."
- "What's in your kitchen?"

### Typography (owner's decision: Fraunces, "A3")

The stencil gives way to a restaurant serif. Reference rendering: `https://claude.ai/artifact/3TXbu4RSEwKp93kFX4zE7M`, band A3.
- **Hero headline:** Fraunces at weight 350, `SOFT` 30, optical size 144, letter-spacing −0.035em, about 100px at 1440. Sentence case, not capitals.
- **Section headings** ("How the rail ranks", "Where the recipes come from", "Only numbers someone measured.", "What's in your kitchen?", "Kitchen closed."): Fraunces at weight 400, optical size 96, letter-spacing −0.02em, sentence case.
- **Ticket and stub titles:** Fraunces at weight 600, replacing the condensed Bricolage Grotesque. This applies to the recipe sheet's title too.
- **Large figures** (the tickets' "2 to buy" number, the docket's counting figures, the 23:58 beside "Kitchen closed"): Fraunces at weight 600 with tabular figures. The LED clock and time tags stay in their dot-matrix face.
- **Unchanged:**
  - Space Mono for ticket text;
  - Caveat Brush for tape and handwriting;
  - Work Sans for body copy and buttons;
  - the white "COOKER" logo tag (Claude's call: it is the brand mark, not a heading).
- **Font package:** load the font from `@fontsource-variable/fraunces`, using the file that carries the `SOFT` and `opsz` axes. Remove packages for faces that are no longer used (Big Shoulders Stencil, Bricolage Grotesque) if nothing else needs them.

### Orange discipline

- One orange primary per screen.
- Orange also marks missing items (highlight on tickets and chips).
- The selected tab is orange-filled (owner's decision). Captions and handwriting are not orange: ink and cream pencil.

## Settled after review (Claude's calls, for the owner to check)

- **Tie-break notes follow the tab,** matching `backend/recipes/finder.py`, so the bracket never credits the wrong rule.
  - Any: "fewest to buy goes first" / "tied: more of it already yours" / "still tied: A to Z".
  - Most: "uses the most of your labels goes first" / "tied: fewest to buy" / "still tied: more of it already yours, then A to Z".
  - The mini rail's order comes only from the finder response; the notes and bracket are derived from the same numbers it returns.
- **The standalone design page is generator source only.** `site/index.src.html` and `site/finder.js` are not required to show the new section correctly. They must still build and load without errors. All new behaviour that needs the API lives in `make_engine.py` substitutions or reads `api`.
- **The nav "Open the Finder" button** carries the user's labels, like the hero button.
- **Example recipes** are chosen from cards without merged ingredient lines, so the demo's to-buy count equals the finder's.

## Builder's calls

These are left to the builder, as long as the anti-goals hold:
- Exact timings and easing, provided motion feels smooth and nothing snaps.
- Which four recipes, and which example labels, as long as the script produces a visible overtake, a tab-switch change and a READY ending, all with real finder counts.
- How the pencil bracket is drawn.
- The paper-feed motion.
- How the quiet/loud nav button swap is triggered.

## Verification

- Browser checks at every listed desktop width, plus slow-API and API-down states. The existing loading ("ranking…") and offline states must still work.
- A short capture of the mini rail loop showing an overtake, a tab switch, and READY.
- No console errors.
- Navigating away and back cleans up (no duplicate canvases, timers or listeners).
- Then one fresh critic round, comparable to the earlier ones.
