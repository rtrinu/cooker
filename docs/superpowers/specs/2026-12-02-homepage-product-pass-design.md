# Homepage product pass: design

Branch: `buttons`. Surface: the homepage at `/` (`frontend/src/pages/HomePage.tsx`, the "kitchen pass" landing page).

## Why

The owner's read: visitors don't click through to the Finder, and the page feels like a concept piece rather than a product. Every critic round agreed: the call to action is weak, buttons and tabs are quiet, and the middle sections repeat a template. The fix must make the page read as a product without giving up its world (the WebGL tile wall, ticket rail, lamps, evening scroll). A first plan that added SaaS-style cards and a stat band scored lower than today (7.65) because it lost identity. A second plan, built from kitchen objects, scored 7.8 and kept identity. This design is that second plan plus the critic's fixes.

Visual reference: the approved mock, `https://claude.ai/artifact/9ozRWwo5E7YLfgStmEaW4Y` (source in the session scratchpad, not in the repo; this document is the spec, the mock is the look).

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
- Overlaps or sideways scroll on phones.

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
- **Widths.** Must hold at 360, 390, 768, 1024, 1440 and 1920.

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
- Hidden on phones (≤600px), where the hero button and the sticky ticket bar cover it.
- The nav links are "How the rail ranks" (anchor), Recipes, and Data.

### Hero

- One primary button under the kitchen labels: "See all {N}, ranked for my kitchen →". {N} is the live number of recipes on the rail (today 28), updated as labels change.
- When N is 0, the button reads "Open the Finder →".
- The button links to `/finder?ingredients=<labels>`, through the app's router.
- No secondary button beside it.
- Keep the "Closest first · N of 30 recipes" plate, the rail arrows, and the third ticket bleeding off the edge.
- The headline stays at 2 lines at 1440.
- Phone: the hero must end before the next section. No hero ticket may overlap the "How the rail ranks" heading. The first phone screen shows the headline, labels, the button and the top of ticket No 01.

### "How the rail ranks" (18:30)

This replaces today's "The whole rail" scene entirely. **Owner's decision: the full stub list of every recipe (`#tally`, `renderTally`, "N more down the rail", and its CSS) is dropped from the homepage.** The hero rail, which scrolls through every recipe with its arrows, and the Finder button cover seeing them all. Remove the code rather than hiding it, so the dead-code check stays clean. Anything else that read `#tally` (the camera's stub-drop observer, the close's top three) must keep working from `hits`. Keep the section's heading, a one-line lede and its time tag.

- **Tabs:** "Any of my ingredients" / "Most of my ingredients", as tape labels.
  - The selected tab is marked with a grease-pencil underline and a slight tilt, not an orange fill (orange discipline).
  - A grease-pencil line under the tabs says what the selected mode means.
  - The tabs drive the mini rail only.
  - Switching must visibly re-order the mini rail; the example kitchen and recipes are chosen so that it does.
- **Example kitchen, marked as such:** a pencil-written label reads "Example kitchen" next to the demo's own tape labels and its "+ Add" field.
- **Mini rail:** four stub tickets on a chrome rail, using the same pendulum physics as the hero rail.
  - Each stub shows its rank number, title, a have/buy meter and "N to buy".
  - The recipes are four real recipes, ranked by the finder endpoint (`any` or `most`) with the example labels, and filtered to those four slugs. Counts are therefore real.
  - Before the loop starts, fetch every step's ranking so the animation never waits.
- **Autoplay script:** with the example labels, a label is written in letter by letter, and a ticket lifts and slides over the others into its new slot and swings. More labels go up, then one is peeled off. The loop must end on a ticket reaching 0 to buy and the red READY stamp landing, then reset.
- **Taking over:** autoplay stops for good on the first pointer, focus or key interaction inside the section. From then on the user can add and remove labels in the demo, and switch tabs; each change re-ranks the four.
- **Tie-break notes:** the three rules ("fewest to buy goes first", "tied: more of it already yours", "still tied: A to Z") are handwritten under the rail. After each re-rank, a pencil bracket moves to join the pair of tickets that a rule actually decided between. A rule with no pair this round is shown faded.
- **Beside the rail** (stacked under it on phones, as two items in a horizontal swipe row):
  - **The Finder ticket:** a paper ticket listing the four in their current order with ✓ (have) and □ (to buy) chips for No 01, plus the caption "the whole rail, as a list you can page through".
  - **The "to buy" slip:** the current No 01's missing items, plus the caption "only what's missing, ready to copy".
  - Both reprint (a short paper-feed motion) every time the rail settles, driven by the same state as the rail. They may never show a different order or list.
- **Handwriting budget:** in this section, only the "Example kitchen" label, the tab-meaning line, the tie-break notes and the two captions are handwritten. No other handwritten copy.
- **Phone:** the mini rail stays horizontal, with four narrow stubs (about 85px each) showing number, count and meter. No stacked cards.

### "Where the recipes come from" (19:45)

This replaces "Recipes with a paper trail" as the heading. The scene stays staged: the delivery docket hangs from a rail under its lamp, as today, with the heading in its own column.

- The docket gains a figures row: recipes and ingredients from `/api/stats`, printed large in the stencil face.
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

### Orange discipline

- One orange primary per screen.
- Orange also marks missing items (highlight on tickets and chips).
- Tabs, captions and handwriting are not orange: tape colour, ink and cream pencil.

## Settled after review (Claude's calls, for the owner to check)

- **Tie-break notes follow the tab,** matching `backend/recipes/finder.py`, so the bracket never credits the wrong rule.
  - Any: "fewest to buy goes first" / "tied: more of it already yours" / "still tied: A to Z".
  - Most: "uses the most of your labels goes first" / "tied: fewest to buy" / "still tied: more of it already yours, then A to Z".
  - The mini rail's order comes only from the finder response; the notes and bracket are derived from the same numbers it returns.
- **The standalone design page is generator source only.** `site/index.src.html` and `site/finder.js` are not required to show the new section correctly. They must still build and load without errors. All new behaviour that needs the API lives in `make_engine.py` substitutions or reads `api`.
- **Phone first screen means 390×844.**
  - On phones (≤600px), the hint line moves below the button.
  - The "More labels" row stays hidden until the user starts adding, as on desktop.
  - No labels are removed; the existing "+N more" chip already folds the rest.
  - At 360px wide, the top of ticket No 01 may fall just below the fold.
- **Docket figures:** recipes from `stats.recipes`; ingredients from `stats.ingredients` (ingredients used in recipes).
- **The nav "Open the Finder" button** carries the user's labels, like the hero button.
- **Example recipes** are chosen from cards without merged ingredient lines, so the demo's to-buy count equals the finder's.

## Builder's calls

These are left to the builder, as long as the anti-goals hold:
- Exact timings and easing, provided motion feels smooth and nothing snaps.
- Which four recipes, and which example labels, as long as the script produces a visible overtake, a tab-switch change and a READY ending, all with real finder counts.
- How the pencil bracket is drawn.
- Exact phone breakpoints.
- The paper-feed motion.
- How the quiet/loud nav button swap is triggered.

## Verification

- Browser checks at every listed width, plus slow-API and API-down states. The existing loading ("ranking…") and offline states must still work.
- A short capture of the mini rail loop showing an overtake, a tab switch, and READY.
- No console errors.
- Navigating away and back cleans up (no duplicate canvases, timers or listeners).
- Then one fresh critic round, comparable to the earlier ones.
