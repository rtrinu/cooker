# Homepage Product Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the kitchen-pass homepage read as a product on desktop: one call to action into the Finder, two-tier controls, a working "How the rail ranks" mini rail, counting docket figures, and Fraunces headings, while keeping the wall, rail, lamps and evening scroll.

**Architecture:**
- Behaviour lives in the design source (`docs/design/landing-2026-11-30/site/`) and is regenerated into `frontend/src/landing/` by the port scripts.
- Pure, testable rules (links, button copy, tie-break rules, demo ranking) go in a new TypeScript module that the generated engine imports.
- The mini rail is a new design-source file, `minirail.js`, that the engine mounts with an API-backed ranker.

**Tech Stack:** React 19 + Vite 8, TypeScript 5.9, `node --test` for unit tests, Playwright (preinstalled) for the browser check, Python 3 (`uv run --no-project`) for `make_engine.py`, PostCSS for `scope-css.cjs`. Fonts come from `@fontsource-variable/fraunces`.

**Spec:** `docs/superpowers/specs/2026-12-02-homepage-product-pass-design.md`

## Global Constraints

- **Never hand-edit the generated files** `frontend/src/landing/engine.js` or `frontend/src/landing/landing.css`. Edit `docs/design/landing-2026-11-30/site/*` and `port/*`, then regenerate:
  - `uv run --no-project python docs/design/landing-2026-11-30/port/make_engine.py docs/design/landing-2026-11-30/site frontend/src/landing/engine.js`
  - `(cd frontend && POSTCSS=$PWD/node_modules/postcss node ../docs/design/landing-2026-11-30/port/scope-css.cjs ../docs/design/landing-2026-11-30/site/app.css src/landing/landing.css)`
- `frontend/src/landing/markup.html` and `frontend/src/landing/host.css` are edited directly.
- **Every task ends green:** `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`. `npx fallow dead-code` may report only `hasNutritionWarning` (which predates this work).
- **Desktop only:** verify at 1024, 1280, 1440 and 1920 wide. At narrow widths there must be no crash and no sideways scroll; there is no phone design work.
- **No invented numbers:** every count comes from `/api/stats` or `/api/recipes/finder`. The only hard-coded data is the example kitchen's labels and the four example recipe slugs.
- **No new rounded cards, dark stat band, green pill or generic feature grid.** "Ready" is always the red READY stamp.
- **Copy, verbatim from the spec:**
  - Hero and last-orders button: `See all {N}, ranked for my kitchen →`; with N = 0: `Open the Finder →`.
  - Nav button: `Open the Finder`.
  - Section headings: "How the rail ranks", "Where the recipes come from", "Only numbers someone measured.", "What's in your kitchen?".
  - Tab lines:
    - Any: "lots of recipes from what you have, fewest to buy first"
    - Most: "one recipe that uses up as much of your kitchen as possible"
  - Tie-break rules:
    - Any: "fewest to buy goes first" / "tied: more of it already yours" / "still tied: A to Z"
    - Most: "uses the most of your labels goes first" / "tied: fewest to buy" / "still tied: more of it already yours, then A to Z"
  - Captions: "Example kitchen", "the whole rail, as a list you can page through", "only what's missing, ready to copy".
- **Reduced motion** (`prefers-reduced-motion: reduce`): no autoplay; counters show their final value; tickets move without swinging.
- **Controls:** keyboard-reachable, visible focus, at least 44px tall. Re-ranks are announced in `#live`.
- **The local backend needs** `DJANGO_SECRET_KEY=dev DJANGO_DEBUG=1 DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost uv run --no-sync python backend/manage.py runserver 127.0.0.1:8000`. The frontend is served by `npx vite preview --port 4173` after `npm run build`.

## Review Focus

1. **Empty kitchen:** with every hero label taken down, both buttons read "Open the Finder →" and link to `/finder` with no `ingredients`. Pinned in Task 1 (`finderHref`, `ctaText`).
2. **Labels with commas, ampersands or accents:** the link must survive the round trip into the Finder. Pinned in Task 1 (`finderHref` encodes).
3. **The visitor acts while autoplay is mid-word:** autoplay must stop at once, and no later script step may change the demo state. Pinned in Task 6 (browser check).
4. **The demo ranking request fails or is slow:** the section shows the example rail in its first state, with no autoplay and no console error, and the hero still works. Pinned in Task 6 (browser check with an aborted finder route).
5. **An example recipe matches none of the demo labels** (the finder omits it): it is still drawn, last, with "N to buy" equal to its total. Pinned in Task 1 (`pickDemo`).

---

### Task 1: Pure rules module

**Files:**
- Create: `frontend/src/landing/rules.ts`
- Test: `frontend/tests/landingRules.test.ts`

**Interfaces:**
- Produces:
  - `type Mode = 'any' | 'most'`
  - `finderHref(labels: string[], mode: Mode): string` returns `/finder` with no labels; otherwise `/finder?ingredients=<encodeURIComponent(labels.join(', '))>`, plus `&mode=most` when mode is `most`.
  - `ctaText(n: number): string`
  - `tieRules(mode: Mode): [string, string, string]`, with the copy from Global Constraints.
  - `type DemoItem = { slug: string; name: string; toBuy: number; used: number; total: number; coverage: number }`
  - `pickDemo(items: DemoItem[], examples: { slug: string; name: string; total: number }[]): DemoItem[]`. It keeps finder order for the examples present, then appends any missing example with `toBuy = total, used = 0, coverage = 0`.
  - `decidingRule(a: DemoItem, b: DemoItem, mode: Mode): 0 | 1 | 2`. It returns the index of the rule that orders a before b, following `backend/recipes/finder.py`:
    - any: toBuy, then coverage, then name;
    - most: used, then toBuy, then coverage and name.

- [ ] **Step 1: Write the failing tests** in `frontend/tests/landingRules.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ctaText, decidingRule, finderHref, pickDemo, tieRules } from '../src/landing/rules.ts'

test('finder link carries labels and mode', () => {
  assert.equal(finderHref([], 'any'), '/finder')
  assert.equal(finderHref(['olive oil', 'garlic'], 'any'), '/finder?ingredients=olive%20oil%2C%20garlic')
  assert.equal(finderHref(['salt'], 'most'), '/finder?ingredients=salt&mode=most')
  assert.equal(finderHref(['mac & cheese', 'jalapeño'], 'any'), '/finder?ingredients=' + encodeURIComponent('mac & cheese, jalapeño'))
})

test('button copy follows the count', () => {
  assert.equal(ctaText(28), 'See all 28, ranked for my kitchen →')
  assert.equal(ctaText(0), 'Open the Finder →')
})

test('tie rules change with the tab', () => {
  assert.deepEqual(tieRules('any'), ['fewest to buy goes first', 'tied: more of it already yours', 'still tied: A to Z'])
  assert.equal(tieRules('most')[0], 'uses the most of your labels goes first')
})

const item = (slug: string, toBuy: number, used: number, total: number, name = slug) => ({ slug, name, toBuy, used, total, coverage: used / total })

test('demo keeps finder order and appends unmatched examples last', () => {
  const ex = [{ slug: 'a', name: 'A', total: 5 }, { slug: 'b', name: 'B', total: 4 }, { slug: 'c', name: 'C', total: 3 }]
  const out = pickDemo([item('b', 1, 3, 4), item('x', 0, 2, 2), item('a', 2, 3, 5)], ex)
  assert.deepEqual(out.map((d) => d.slug), ['b', 'a', 'c'])
  assert.deepEqual(out[2], { slug: 'c', name: 'C', toBuy: 3, used: 0, total: 3, coverage: 0 })
})

test('the deciding rule names why a ticket is ahead', () => {
  assert.equal(decidingRule(item('a', 1, 2, 3), item('b', 2, 2, 4), 'any'), 0)
  assert.equal(decidingRule(item('a', 2, 3, 5), item('b', 2, 2, 4), 'any'), 1)
  assert.equal(decidingRule(item('a', 2, 2, 4, 'Apple'), item('b', 2, 2, 4, 'Bean'), 'any'), 2)
  assert.equal(decidingRule(item('a', 4, 5, 9), item('b', 1, 3, 4), 'most'), 0)
  assert.equal(decidingRule(item('a', 1, 3, 4), item('b', 2, 3, 5), 'most'), 1)
})
```

- [ ] **Step 2: Run** `cd frontend && npm test`. Expected: FAIL, because `rules.ts` is not found.
- [ ] **Step 3: Implement** the five exports in `frontend/src/landing/rules.ts` exactly as typed in Interfaces. Compare names with `localeCompare(..., undefined, { sensitivity: 'base' })`, as the backend uses casefold.
- [ ] **Step 4: Run** `cd frontend && npm test`. Expected: all pass, 18 existing + 5 new.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/landing/rules.ts frontend/tests/landingRules.test.ts
git commit -m "feat(home): pure rules for finder links, button copy, tie-breaks and demo ranking"
```

### Task 2: API additions for stats and the demo ranker

**Files:**
- Modify: `frontend/src/landing/data.ts`

**Interfaces:**
- Consumes: `Mode`, `DemoItem`, `pickDemo` from Task 1.
- Produces, on `LandingApi`:
  - `stats: { recipes: number; ingredients: number }`, where `ingredients` is `ingredients_total` from `/api/stats`. `total` stays and equals `stats.recipes`.
  - `rankDemo(labels: string[], mode: Mode, examples: { slug: string; name: string; total: number }[]): Promise<DemoItem[]>`. It calls `getFinder({ ingredients: labels.join(', '), mode, pageSize: 100 })`, maps each item to a `DemoItem` (`toBuy` = the split `need` length as in `rank`; `used` = `matched.length`; `total` = `max(total_ingredients, toBuy)`; `coverage` = `pantry_coverage`), and returns `pickDemo(mapped, examples)`. Results are cached per `mode + '|' + sorted labels`.
  - `demoExamples(slugs: string[]): { slug: string; name: string; total: number }[]` builds from `recipes`. `total` comes from a one-off `getRecipeBySlug` ingredient count, fetched in `loadLandingApi` for the four demo slugs.

- [ ] **Step 1: Implement** the three members above in `data.ts`. `stats` comes from the existing `getStats()` call.
- [ ] **Step 2: Run** `cd frontend && npm run typecheck && npm test`. Expected: pass.
- [ ] **Step 3: Pick the four example slugs and the example labels**, and record them in `rules.ts` as `export const DEMO = { slugs: [...4], start: [...labels], script: [...] }`. The values must come from querying the local API, and must meet all of these:
  - the cards have no merged ingredient lines (none of the `MERGED` keys in `data.ts`);
  - in `any` the script produces at least one overtake;
  - switching to `most` at some step changes which slug is first;
  - the final step makes one slug reach `toBuy` 0.

  Prove it with a one-off script against `http://127.0.0.1:8000/api/recipes/finder` that prints the order per step and mode. Paste the output into the commit message body.
- [ ] **Step 4: Add a test** to `landingRules.test.ts` that the shape is valid: `DEMO.slugs.length === 4`, and `DEMO.script` is a list of `{ add?: string; drop?: string; mode?: Mode }` whose last element is not a `mode` step. Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/landing/data.ts frontend/src/landing/rules.ts frontend/tests/landingRules.test.ts
git commit -m "feat(home): stats and demo ranker on the landing API"
```

### Task 3: Fraunces headings and the two-tier controls (styles and fonts)

**Files:**
- Modify: `docs/design/landing-2026-11-30/site/app.css` (append a `/* ---------- product pass ---------- */` block)
- Modify: `frontend/src/pages/HomePage.tsx` (font imports)
- Modify: `frontend/package.json`, `frontend/package-lock.json`
- Modify: `docs/design/landing-2026-11-30/port/scope-css.cjs` (add `'Fraunces'` → `'Fraunces Variable'` to the family renames)
- Regenerate: `frontend/src/landing/landing.css`

**Interfaces:**
- Produces these CSS classes for later tasks:
  - `.btn` (primary orange slab with a torn bottom edge, min-height 48px, lift on hover, visible `:focus-visible` ring);
  - `.btn.big` (min-height 62px);
  - `.btn.quiet` (cream outline form);
  - `.link` (secondary: Space Mono, uppercase, underline offset 5px, thickness 2px);
  - `.ptab` (tape tab; `[aria-pressed=true]` is orange-filled with a grease-pencil underline and a −1.5deg tilt).

- [ ] **Step 1: Install fonts.** `cd frontend && npm i @fontsource-variable/fraunces`. In `HomePage.tsx`, import `@fontsource-variable/fraunces/full` (it carries the `SOFT` and `opsz` axes; check the file name under `node_modules/@fontsource-variable/fraunces/` before writing the import). Remove the `@fontsource/big-shoulders-stencil-display` import and package only if `grep -r "Big Shoulders" docs/design/landing-2026-11-30/site frontend/src` finds no remaining use after Step 2. Keep Bricolage: the logo tag uses it.
- [ ] **Step 2: Write the CSS.**
  - Headings, with values from the spec:
    - `h1.poster`: Fraunces 350, `font-variation-settings:'SOFT' 30,'opsz' 144`, letter-spacing −0.035em, `text-transform:none`, about 100px at 1440, 2 lines;
    - section `h2` and `.closed-big`: Fraunces 400, `'opsz' 96`, −0.02em, `text-transform:none`;
    - `.ticket h3`, `.st h4`, `.sheet h2`, `.paper h3`, `#panel h3`: Fraunces 600, `text-transform:none`;
    - big figures (`.ticket .buy b`, `.figs b`, `.closed-big time` digits): Fraunces 600 with `font-variant-numeric:tabular-nums`.
  - The `.btn`, `.btn.big`, `.btn.quiet`, `.link` and `.ptab` classes as in Interfaces.
  - Delete `.ticket .open` (underline) only after Task 4 moves it onto `.link`.
- [ ] **Step 3: Regenerate** `landing.css` (command in Global Constraints) and run `cd frontend && npm run build`. Expected: built, with no unresolved font import.
- [ ] **Step 4: Browser check.** Shoot `/` at 1440×900 (Playwright, real backend) and confirm the headline renders in Fraunces on 2 lines and no text overlaps the rail.
- [ ] **Step 5: Commit**

```bash
git add docs/design/landing-2026-11-30/site/app.css docs/design/landing-2026-11-30/port/scope-css.cjs frontend/src/landing/landing.css frontend/src/pages/HomePage.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat(home): Fraunces headings and two-tier control styles"
```

### Task 4: Calls to action and control re-skins

**Files:**
- Modify: `frontend/src/landing/markup.html`
- Modify: `docs/design/landing-2026-11-30/site/app.js`
- Modify: `docs/design/landing-2026-11-30/port/make_engine.py` (emit `import { ctaText, finderHref } from './rules.ts'` at the top of `engine.js`)
- Regenerate: `frontend/src/landing/engine.js`

**Interfaces:**
- Consumes: `finderHref`, `ctaText`, `Mode` (Task 1); `.btn`, `.btn.big`, `.btn.quiet`, `.link` (Task 3).
- Produces:
  - the engine state `let demoMode = 'any'` (Task 5 sets it);
  - `renderCtas()`, called from `paint()` and whenever `demoMode` changes. It sets `href` and text on `#cta-hero`, `#cta-close` and `#nav-cta`, using `finderHref(pantry, demoMode)` and `ctaText(hits.length)`. `#nav-cta` keeps the text "Open the Finder".

- [ ] **Step 1: Markup.**
  - Nav: replace the links with "How the rail ranks" (`#how`), Recipes and Data, plus `<a class="btn quiet" id="nav-cta" href="/finder">Open the Finder</a>`.
  - Hero: add `<a class="btn big" id="cta-hero" href="/finder">` under the labels.
  - Last orders: add `<a class="btn big" id="cta-close" href="/finder">` under the form, and remove `#to-finder`.
  - Recipe sheet: "Copy the shopping list" gets `class="link"`; the ticket "Open the recipe" gets `class="link"`.
- [ ] **Step 2: Engine.**
  - Add `renderCtas()` and call it as stated.
  - The nav swap: an IntersectionObserver on `#cta-hero` toggles `.quiet` off on `#nav-cta` when the hero button is not intersecting.
  - Remove the green "ready" styling anywhere it remains (`grep -n "7bd35a\|ok}" site/`).
- [ ] **Step 3: Regenerate** `engine.js` and `landing.css`. Run the four CI commands. Expected: pass.
- [ ] **Step 4: Browser check** at 1440, with the real backend:
  - `#cta-hero` text equals `See all ${n}, ranked for my kitchen →`, where n is `#track .ticket` count;
  - after taking every label down, it reads `Open the Finder →` and its href is `/finder`;
  - clicking it lands on `/finder?ingredients=…` with the Finder showing results;
  - `#nav-cta` has `.quiet` at scrollY 0, and does not at the "How the rail ranks" section.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/landing/markup.html docs/design/landing-2026-11-30/site/app.js docs/design/landing-2026-11-30/port/make_engine.py frontend/src/landing/engine.js frontend/src/landing/landing.css
git commit -m "feat(home): one call to action into the Finder, two-tier controls"
```

### Task 5: "How the rail ranks" mini rail

**Files:**
- Create: `docs/design/landing-2026-11-30/site/minirail.js`
- Modify: `docs/design/landing-2026-11-30/site/app.js` (remove `renderTally`, `stubHTML` use in tally, the "more down the rail" handler, and `Camera.watch` on `.stub-rail`; keep `stubHTML` only if `renderClose` still uses it)
- Modify: `docs/design/landing-2026-11-30/site/app.css` (styles for `.how`, `.mini`, `.st`, `.fticket`, `.slip`, `.bracket`; delete the tally-only rules)
- Modify: `docs/design/landing-2026-11-30/port/make_engine.py` (append `minirail.js` inside `mountLanding` and start it with `api.rankDemo`; import `tieRules`, `decidingRule` and `DEMO` from `./rules.ts`)
- Modify: `frontend/src/landing/markup.html` (replace the 18:30 section body)
- Regenerate: `engine.js`, `landing.css`

**Interfaces:**
- Consumes: `api.rankDemo`, `api.demoExamples` (Task 2); `tieRules`, `decidingRule`, `DEMO`, `Mode` (Tasks 1 and 2); `.ptab` (Task 3); `demoMode` and `renderCtas()` (Task 4); the pendulum `moveTo`/`wake` physics in `app.js`.
- Produces:
  - `MiniRail(root: Element, rank: (labels, mode) => Promise<DemoItem[]>, examples)`, returning `{ setMode(mode), add(label), drop(label), stop(), destroy() }`;
  - `minirail.onMode = (mode) => { demoMode = mode; renderCtas() }`.

- [ ] **Step 1: Markup** for the 18:30 section:
  - the clock "Service · 18:30";
  - `<h2 id="rk-h">How the rail ranks</h2>` and a one-line lede;
  - two `button.ptab` tabs with `aria-pressed` and `data-mode`;
  - `<p class="means">` for the tab line;
  - `.mini` holding a pencil "Example kitchen" label, a `+ Add` writer, a tape strip, a chrome bar, four `.st` stubs, three `.rule` spans and a `.bracket`;
  - beside it, `.fticket` and `.slip` with their captions.
- [ ] **Step 2: `minirail.js` rendering.**
  - From a `DemoItem[]`, set each stub's rank number, title, meter width (`used/total`), "N to buy", or the READY stamp at 0.
  - Move stubs with the shared physics: an overtaking stub lifts and travels over the others, then swings.
  - Re-print `.fticket` (the 4 names in order, ✓/□ chips for No 01 from its have and need) and `.slip` (No 01's need) from the same array, with a short paper-feed transition.
  - Fill the three `.rule` spans from `tieRules(mode)`.
  - Place `.bracket` under the first adjacent pair whose `decidingRule` is 1 or 2, and fade the rules not used this round.
  - Announce "No 01: {name}, {n} to buy" in `#live`.
- [ ] **Step 3: `minirail.js` behaviour.**
  - Prefetch every `DEMO.script` state in both modes with `Promise.all` before the first step.
  - Autoplay: write `add` labels letter by letter (about 120ms per letter); peel `drop` labels; apply `mode` steps through `setMode`; hold about 2.6s per step; end on the READY step, then reset to `DEMO.start`.
  - Autoplay stops for good on the first `pointerdown`, `focusin` or `keydown` inside the section. A pending timer is cancelled, and the `dead`/`stopped` flag is checked after every await.
  - After the stop, the writer accepts labels (Enter adds; clicking a tape removes) and the tabs switch mode, each calling `rank` live.
  - With reduced motion: no autoplay, the first state is drawn, and moves are instant.
  - If prefetch rejects: draw `DEMO.start` from `examples` with `pickDemo([], examples)`, keep the tabs and writer disabled with `aria-disabled`, and log nothing.
- [ ] **Step 4: Regenerate**, then run the four CI commands and `npx fallow dead-code`. Expected: pass, with only `hasNutritionWarning` flagged.
- [ ] **Step 4b: Standalone design page still loads.** `site/index.src.html` includes `<!--INCLUDE:minirail.js-->` but never starts it, because it has no API ranker. Run `node docs/design/landing-2026-11-30/build.mjs docs/design/landing-2026-11-30/site/index.src.html /tmp/standalone.html` and open the output in Playwright. Expected: no `pageerror`.
- [ ] **Step 5: Commit**

```bash
git add docs/design/landing-2026-11-30/site docs/design/landing-2026-11-30/port/make_engine.py frontend/src/landing
git commit -m "feat(home): working mini rail explains Any vs Most, replacing the full stub list"
```

### Task 6: Docket figures, headings, receipt, and the browser check

**Files:**
- Modify: `frontend/src/landing/markup.html` (19:45 heading "Where the recipes come from"; a docket `.figs` row with `data-count="recipes"` and `data-count="ingredients"`; the row "Every card: linked to its original, licence recorded")
- Modify: `docs/design/landing-2026-11-30/site/app.js` (count-up; receipt items)
- Create: `docs/design/landing-2026-11-30/port/check-home.cjs` (Playwright check)
- Regenerate: `engine.js`, `landing.css`

**Interfaces:**
- Consumes: `api.stats` (Task 2); the mini rail DOM (Task 5); `#cta-hero` (Task 4).
- Produces: `node docs/design/landing-2026-11-30/port/check-home.cjs <baseUrl>`, which exits 0 when every check passes and prints one line per failure.

- [ ] **Step 1: Count-up.**
  - When the docket is 50% in view, once, each `[data-count]` animates from 0 to `api.stats[key]` over 2000ms with ease-out cubic (`1-(1-t)^3`), as integers.
  - Under reduced motion, write the final value at once.
- [ ] **Step 2: Receipt.** `renderTallyReceipt` lists labels up (`pantry.length`), tickets on the rail (`hits.length`), shopping list (`hits[0]?.need.length ?? 0` items), accounts made 0, and numbers invented 0. It replaces the current rows.
- [ ] **Step 3: Write `check-home.cjs`.** It asserts at 1024, 1280, 1440 and 1920 wide, against the given base URL:
  1. `document.documentElement.scrollWidth === innerWidth`, and there are no `pageerror` or console errors.
  2. `#cta-hero` text matches `ctaText(#track .ticket count)`.
  3. Mini rail:
     - after 15s of autoplay, `.st.ready` has existed at least once;
     - the first stub's slug changed at least once while `.ptab[data-mode=most]` was pressed;
     - at every check, the order of `.fticket li` names equals the order of `.st` titles.
  4. Take-over: dispatch `pointerdown` in the section mid-word. The demo's tape labels and stub order must then not change for 5s.
  5. With `page.route('**/api/recipes/finder**', r => r.abort())` registered after the hero loads: the 18:30 section shows four stubs, there is no autoplay, and there are no console errors.
  6. The docket's figures equal `/api/stats` `recipes` and `ingredients_total` after 3s.
  7. Navigate to `/recipes` and back: there is exactly one `#wall` canvas, and no errors.
  8. The hero ends before the next section: the bottom of the lowest `#track .ticket` is above the top of `#rk-h`; the headline is 2 lines at 1440 (`h1.poster` height < 2.2 × its line height).
  9. When "Most" is pressed in the demo, `#cta-hero` href ends with `&mode=most`.
- [ ] **Step 4: Run it against the built app.** Use `npm run build && npx vite preview --port 4173` with the backend up, then `node docs/design/landing-2026-11-30/port/check-home.cjs http://127.0.0.1:4173`. Expected: exit 0. Fix failures in the owning task's files, then regenerate.
- [ ] **Step 5: Commit**

```bash
git add frontend/src/landing docs/design/landing-2026-11-30
git commit -m "feat(home): counting docket figures, itemised receipt, desktop browser check"
```

### Task 7: Docs and critic round

**Files:**
- Modify: `docs/design/landing-2026-11-30/port/README.md` (add `minirail.js`, `rules.ts` and `check-home.cjs` to the regenerate and verify steps)
- Modify: `docs/design/landing-2026-11-30/log.md` (a "Product pass" section with the critic's score)

- [ ] **Step 1: Update the README** with the three new files and their commands.
- [ ] **Step 2: Capture** 1440 stills (hero, how the rail ranks, docket, close) and a mini rail motion sheet with the existing capture tooling, against the built app.
- [ ] **Step 3: Run one fresh critic round** with the brief from the spec's "Why", desktop captures only. Record the score and the top three problems in `log.md`.
- [ ] **Step 4: Commit and push**

```bash
git add docs/design/landing-2026-11-30
git commit -m "docs(home): product pass port notes and critic round"
git push origin buttons
```
