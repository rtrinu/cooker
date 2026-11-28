# Search Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a search button is pressed, show a loading state on that button, then scroll to the results and flash a success state when they arrive.

**Architecture:** A pure function `settleSearch` decides, from the URL search string the user submitted and the current query state, when a search has settled. A hook `useSearchFeedback` wraps it: it holds the pending target, exposes a `ButtonStatus`, scrolls a results ref into view on settle, and clears the success state after a delay. `Button` gains a `status` prop that renders a spinner or a check mark. Finder, Recipes and Home wire the hook to their existing search forms.

**Tech Stack:** React 19, TanStack Query 5, react-router-dom 7, Tailwind CSS 4, Node 25 built-in test runner (native TypeScript type stripping, no new dependencies).

**Spec:** No design doc. The request, verbatim: "when i press search recipe, the screen should scroll down to indicate that there success, also buttons should have some kind of success/loading indication". Decisions taken from it are listed under Global Constraints.

## Global Constraints

- Buttons in scope: "Find recipes" on `/finder` and `/` (home hero), "Try eggs, flour, butter" on `/finder`, "Search" on `/recipes`. Category/cuisine selects, sliders, tabs and pagination do not trigger feedback.
- `ButtonStatus = 'idle' | 'loading' | 'success'`.
- Loading: button keeps its label, shows a leading spinner, sets `aria-busy="true"`. The button stays enabled (resubmitting is harmless; `disabled:opacity-40` would read as "broken").
- Success: leading check mark `✓` for `SUCCESS_MS = 1600` ms, then back to idle.
- Error: no success mark; the button returns to idle and the page still scrolls to the results area, where `ErrorState` shows the message.
- Scroll: `element.scrollIntoView({ block: 'start' })` with no `behavior`, so the existing CSS (`html { scroll-behavior: smooth }`, `auto` under `prefers-reduced-motion`) decides the animation. Focus does not move.
- Spinner uses Tailwind `animate-spin motion-reduce:animate-none`; both icons are `aria-hidden`.
- Empty Finder submit (no ingredients) gives no feedback: no loading, no scroll, no success.
- No new npm dependencies. Tests run with `node --test`.
- Do not raise any `.fallowrc.json` threshold. Baselines today: `HomePage` cyclomatic 20, `PantryForm` cyclomatic 10, `RecipesPage` cyclomatic 28 (already over its 25 override, pre-existing). Do not add branches to these three functions.

## Review Focus

- Resubmitting the exact same search (same URL, cached data, no refetch): must still scroll and flash success at once, not hang in loading.
- react-router 7 runs navigations in `startTransition`, so the render right after `track()` still shows the old URL with `isFetching: false`. Feedback must wait for the URL to match the target, never settle on the old results. Covered by `settleSearch` test "waits while the URL has not caught up".
- Home → Finder with data already cached: `RouteMain` (`src/components/SiteLayout.tsx:148`) calls `window.scrollTo(top)` in a parent effect that runs after the Finder's effect in the same commit. The hook must scroll in a `requestAnimationFrame` so it lands after that reset. Checked in Task 3, Step 4, item 5.
- On `/finder?mode=most`, resubmitting the same ingredients drops `mode` from the URL. Comparing full search strings (not just `ingredients`) keeps the button in loading until the new tab's data is in. Covered by the "waits while the URL has not caught up" test (different strings).
- Query error after retry (`retry: 1` in `src/main.tsx`): button must leave loading. Covered by `settleSearch` test "settles to idle and scrolls on error".

---

## File Structure

- Create `frontend/src/lib/searchFeedback.ts` — `settleSearch` (pure) and `useSearchFeedback` (hook). No `.tsx`, no extensionless relative value imports, so Node can load it directly.
- Create `frontend/tests/searchFeedback.test.ts` — Node test runner tests for `settleSearch`. Outside `src/`, so `tsc -b` (which only includes `src` with `types: ["vite/client"]`) never sees `node:test`.
- Modify `frontend/package.json` — add `"test": "node --test tests/"`.
- Modify `.github/workflows/ci.yml` — run `npm test` in the frontend job.
- Modify `frontend/src/components/Button.tsx` — `ButtonStatus` type and `status` prop.
- Modify `frontend/src/components/PantryForm.tsx`, `frontend/src/components/SearchForm.tsx` — pass a `status` prop through to the submit `Button`.
- Modify `frontend/src/pages/FinderPage.tsx`, `frontend/src/pages/RecipesPage.tsx`, `frontend/src/pages/HomePage.tsx` — wire the hook.

---

### Task 1: `settleSearch` and the test runner

**Files:**
- Create: `frontend/src/lib/searchFeedback.ts`
- Create: `frontend/tests/searchFeedback.test.ts`
- Modify: `frontend/package.json` (scripts)
- Modify: `.github/workflows/ci.yml:44-47`

**Interfaces:**
- Produces:
  ```ts
  export type SearchProgress =
    | { phase: 'idle' }
    | { phase: 'waiting'; target: string }
    | { phase: 'success' }
  export type SearchSnapshot = { key: string; isFetching: boolean; isError: boolean }
  export function settleSearch(
    progress: SearchProgress,
    snapshot: SearchSnapshot,
  ): { progress: SearchProgress; scroll: boolean }
  ```
  `key` and `target` are both `URLSearchParams#toString()` output, so encodings match.

- [ ] **Step 1: Write the failing tests** in `frontend/tests/searchFeedback.test.ts`, importing `{ settleSearch }` from `'../src/lib/searchFeedback.ts'` and using `node:test` + `node:assert/strict`:

  ```ts
  const waiting = { phase: 'waiting', target: 'ingredients=eggs' } as const

  test('leaves idle and success alone', () => {
    for (const progress of [{ phase: 'idle' }, { phase: 'success' }] as const) {
      assert.deepEqual(
        settleSearch(progress, { key: 'ingredients=eggs', isFetching: false, isError: false }),
        { progress, scroll: false },
      )
    }
  })
  test('waits while the URL has not caught up', () => {
    assert.deepEqual(
      settleSearch(waiting, { key: 'ingredients=eggs&mode=most', isFetching: false, isError: false }),
      { progress: waiting, scroll: false },
    )
  })
  test('waits while the matching query is fetching', () => {
    assert.deepEqual(
      settleSearch(waiting, { key: 'ingredients=eggs', isFetching: true, isError: false }),
      { progress: waiting, scroll: false },
    )
  })
  test('settles to success and scrolls when the query is done', () => {
    assert.deepEqual(
      settleSearch(waiting, { key: 'ingredients=eggs', isFetching: false, isError: false }),
      { progress: { phase: 'success' }, scroll: true },
    )
  })
  test('settles to idle and scrolls on error', () => {
    assert.deepEqual(
      settleSearch(waiting, { key: 'ingredients=eggs', isFetching: false, isError: true }),
      { progress: { phase: 'idle' }, scroll: true },
    )
  })
  ```

- [ ] **Step 2: Add the script** `"test": "node --test tests/"` to `frontend/package.json`, then run it.

  Run: `cd frontend && npm test`
  Expected: FAIL — `ERR_MODULE_NOT_FOUND` for `src/lib/searchFeedback.ts`.

- [ ] **Step 3: Implement `settleSearch` and the two types** in `frontend/src/lib/searchFeedback.ts`. Returns the same `progress` object (not a copy) when nothing changes, so the hook can skip `setState` by identity.

- [ ] **Step 4: Run the tests**

  Run: `cd frontend && npm test`
  Expected: 5 tests pass.

- [ ] **Step 5: Add `- run: npm test` after `npm run typecheck`** in the frontend job of `.github/workflows/ci.yml`.

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/src/lib/searchFeedback.ts frontend/tests/searchFeedback.test.ts frontend/package.json .github/workflows/ci.yml
  git commit -m "feat(web): decide when a submitted search has settled"
  ```

---

### Task 2: `Button` status and `useSearchFeedback`

**Files:**
- Modify: `frontend/src/components/Button.tsx`
- Modify: `frontend/src/lib/searchFeedback.ts`
- Modify: `frontend/src/components/PantryForm.tsx:15-22, 196, 229`
- Modify: `frontend/src/components/SearchForm.tsx`

**Interfaces:**
- Consumes: `settleSearch`, `SearchProgress`, `SearchSnapshot` (Task 1).
- Produces:
  ```ts
  // Button.tsx
  export type ButtonStatus = 'idle' | 'loading' | 'success'
  Button props += { status?: ButtonStatus }   // undefined behaves as 'idle'
  // searchFeedback.ts
  export const SUCCESS_MS = 1600
  export function useSearchFeedback(
    snapshot: SearchSnapshot,
    initialTarget?: string | null,
  ): {
    status: ButtonStatus
    resultsRef: RefObject<HTMLElement | null>
    track: (target: string) => void
  }
  // PantryForm and SearchForm props += { status?: ButtonStatus }, forwarded to the submit Button
  ```

- [ ] **Step 1: Add `status` to `Button`.** Destructure `status` out of props. Render `data-status={status ?? 'idle'}`, `aria-busy={status === 'loading' || undefined}`, and, before `children`, a 1em icon slot when status is not idle:
  - loading: `<span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />`
  - success: `<span aria-hidden="true">✓</span>`
  Add `gap-2` to `base`. `ButtonLink` is unchanged. `ButtonStatus` lives in `Button.tsx`; `searchFeedback.ts` imports it with `import type` (erased, so Node still loads the file).

- [ ] **Step 2: Implement `useSearchFeedback`** in `searchFeedback.ts`:
  - `progress` state, initialised to `{ phase: 'waiting', target: initialTarget }` when `initialTarget` is a non-empty string, else `{ phase: 'idle' }`.
  - `track(target)` sets `{ phase: 'waiting', target }`.
  - One effect on `[progress, snapshot.key, snapshot.isFetching, snapshot.isError]`: call `settleSearch`; if the returned progress differs by identity, set it; if `scroll`, schedule `resultsRef.current?.scrollIntoView({ block: 'start' })` with `requestAnimationFrame` and cancel it in cleanup. Comment why: `RouteMain` resets scroll to the top in a parent effect that runs after this one.
  - A second effect: while `phase === 'success'`, a `SUCCESS_MS` timeout sets idle; clear it in cleanup (so a new `track` mid-success cancels it).
  - `status`: `waiting` → `'loading'`, `success` → `'success'`, else `'idle'`.

- [ ] **Step 3: Forward `status`** through `PantryForm` (both submit `Button`s at lines 196 and 229) and `SearchForm`. Optional prop with no default value, so PantryForm's cyclomatic count stays at 10.

- [ ] **Step 4: Verify**

  Run: `cd frontend && npm test && npm run lint && npm run typecheck`
  Expected: tests pass, no lint errors, typecheck clean.

- [ ] **Step 5: Commit**

  ```bash
  git add frontend/src/components/Button.tsx frontend/src/lib/searchFeedback.ts frontend/src/components/PantryForm.tsx frontend/src/components/SearchForm.tsx
  git commit -m "feat(web): add loading and success states to buttons"
  ```

---

### Task 3: Wire Finder and Home

**Files:**
- Modify: `frontend/src/pages/FinderPage.tsx`
- Modify: `frontend/src/pages/HomePage.tsx:98-108`

**Interfaces:**
- Consumes: `useSearchFeedback`, `ButtonStatus` (Task 2).
- Produces: navigation state `{ scrollToResults: true }` on `/finder`, read once on Finder mount.

- [ ] **Step 1: Home.** In the `PantryForm` `onSubmit`, pass `{ state: { scrollToResults: true } }` as the second `navigate` argument for both branches (one argument, no new ternary, so `HomePage` stays at cyclomatic 20). Finder ignores it when there are no ingredients.

- [ ] **Step 2: Finder.**
  - Add `finderSearch(value: string): string` at module scope: `new URLSearchParams({ ingredients: value }).toString()`. Use it for both navigations (`navigate(\`/finder?${search}\`)`), replacing the hand-encoded Try URL; empty submit still goes to `/finder`.
  - Call `useSearchFeedback({ key: params.toString(), isFetching: results.isFetching, isError: results.isError }, initialTarget)` where `initialTarget` is `params.toString()` if `ingredients.trim()` and `location.state` has `scrollToResults === true`, else `null`. Read state via `useLocation()` and narrow `location.state as { scrollToResults?: boolean } | null`.
  - Track which button started the search: `const [origin, setOrigin] = useState<'form' | 'example'>('form')`. Form submit: if value is non-empty, `setOrigin('form')` and `track(finderSearch(value))`. Try button: `setOrigin('example')` and `track(...)`. Pass `status={origin === 'form' ? status : 'idle'}` to `PantryForm` and the mirror to the Try `Button`.
  - Attach `resultsRef` to the results `<section className="bg-field section-sm">`.
  - Inside that section, before the conditional blocks, add `<p role="status" className="sr-only">` whose text is `` `${results.data.count} recipes found` `` when `status === 'success'` and `results.data` exists, else empty. It must always render so screen readers register the live region before it changes.

- [ ] **Step 3: Verify static checks**

  Run: `cd frontend && npm test && npm run lint && npm run typecheck && npm run analyze`
  Expected: all pass; `analyze` reports `HomePage` cyclomatic 20 and no new finding for `FinderPage`. If `FinderPage` breaches the default limit, move the tab group JSX into a `FinderTabs` component in the same file rather than adding an override.

- [ ] **Step 4: Verify in the browser** (backend `runserver` + `npm run dev`, see `frontend/README.md`). Each must hold:
  1. `/finder`, type `eggs`, press Find recipes: spinner on the button, then the page scrolls so the results section is at the top, then `✓` for about 1.6 s.
  2. Press Find recipes again unchanged: scroll and `✓` happen at once, no stuck spinner.
  3. Press Try eggs, flour, butter: the Try button shows the states, Find recipes stays idle.
  4. Clear the input and submit: no spinner, no scroll.
  5. From `/`, submit `eggs` twice across visits (second visit hits the cache): `/finder` ends scrolled to results both times.
  6. With the OS "reduce motion" setting on: the scroll jumps instead of animating and the spinner does not rotate.
  7. Stop the backend and submit: spinner, then scroll to the error message, no `✓`.

- [ ] **Step 5: Commit**

  ```bash
  git add frontend/src/pages/FinderPage.tsx frontend/src/pages/HomePage.tsx
  git commit -m "feat(finder): scroll to results and show button feedback on search"
  ```

---

### Task 4: Wire Recipes

**Files:**
- Modify: `frontend/src/pages/RecipesPage.tsx:156-170, 230-236, 317`

**Interfaces:**
- Consumes: `useSearchFeedback` (Task 2); `SearchForm` `status` prop (Task 2).

- [ ] **Step 1: Make `updateParam` return `next.toString()`** (return type `string`). Existing callers ignore it.

- [ ] **Step 2: Wire the hook.** `useSearchFeedback({ key: params.toString(), isFetching: recipes.isFetching, isError: recipes.isError })`. `SearchForm` `onSubmit={(value) => track(updateParam('q', value))}` and `status={status}`. Attach `resultsRef` to the `<div className="mt-8">` results wrapper. Empty `q` is a valid search here (all recipes), so it is tracked. No new branches in `RecipesPage`. The existing `aria-live` total already announces the result.

- [ ] **Step 3: Verify static checks**

  Run: `cd frontend && npm test && npm run lint && npm run typecheck && npm run build && npm run analyze`
  Expected: all pass; `analyze` shows `RecipesPage` cyclomatic still 28 (not higher).

- [ ] **Step 4: Verify in the browser.**
  1. `/recipes`, search `soup`: spinner, scroll to the list, `✓`.
  2. Move the calorie slider and immediately press Search: the button stays in loading until the list for both the query and the new range arrives.
  3. Changing category, cuisine or page does not scroll or touch the button.

- [ ] **Step 5: Commit**

  ```bash
  git add frontend/src/pages/RecipesPage.tsx
  git commit -m "feat(recipes): scroll to results and show button feedback on search"
  ```
