# Pantry Ghost Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Insert only the pre-comma part of ingredient names everywhere, and show the top suggestion as Tab-acceptable ghost text in the pantry input.

**Architecture:** Pure helpers in `frontend/src/lib/pantry.ts` decide names and the ghost. A hook `usePantrySuggestions` moves the suggestions query out of `PantryForm` and returns cleaned names plus the ghost. A `GhostInput` component renders the input with an `aria-hidden` overlay on top (pointer-events none, typed text invisible, completion faded) and owns the Tab / → / Escape handling.

**Tech Stack:** React 19, TanStack Query 5, Tailwind 4, Node test runner (`npm test`).

**Spec:** `docs/superpowers/specs/2026-11-28-pantry-ghost-completion-design.md`

## Global Constraints

- Every name entering the pantry input is `pantryName(name)`: text before the first comma, trimmed.
- Ghost only on the pantry input (Home hero, Finder compact); no backend change; no `/recipes` change.
- Tab (without Shift) and → (caret at end) accept only while a ghost is visible; otherwise default key behaviour. Shift+Tab never intercepted.
- Escape hides the ghost until the input text changes.
- Ghost hidden when: input not focused, suggestions are for an older term, or the text overflows the input.
- Ghost layer is `aria-hidden`; chips remain the accessible path.
- `fallow audit --base master` must stay clean (CI gate). `PantryForm` is at its override ceiling (cyclomatic 10, cognitive 17): it must not get more complex; that is why the query moves to a hook and the key handling to `GhostInput`.

## Review Focus

- Typing fast past a term ("bro" → "brocc" before the query returns): ghost must not show the old term's completion. Pinned by the browser check in Task 2 Step 5 (item 5) and by `usePantrySuggestions` returning `ghost: null` when the data's term differs from the current term.
- Tab with no ghost (empty input, chosen term, no suggestions) must move focus. Browser check item 3.
- Accepting a name already in the pantry ("eggs, egg" → "Eggs") must not duplicate it: `suggestionNames` drops chosen names, so no ghost. Pinned by `ghostFor`/`suggestionNames` tests.
- Case: typed "BROC" with suggestion "Broccoli" shows ghost "coli" (overlay prints the typed text as typed, then the rest of the name). Pinned by `ghostFor` test.
- Suggestions that collapse to one name ("Broccoli, raw", "Broccoli, frozen") show once. Pinned by `suggestionNames` test.

---

## File Structure

- Modify `frontend/src/lib/pantry.ts` — `pantryName`, `suggestionNames`, `ghostFor`, `Ghost` type.
- Modify `frontend/tests/pantry.test.ts` — tests for those.
- Create `frontend/src/lib/usePantrySuggestions.ts` — query + cleaned names + ghost.
- Create `frontend/src/components/GhostInput.tsx` — input + overlay + keys.
- Modify `frontend/src/components/PantryForm.tsx` — use the hook, chips from names, `GhostInput` in both layouts.
- Modify `frontend/src/components/IngredientPicker.tsx:80` — `displayName` starts from `pantryName(name)`.

---

### Task 1: Comma-free names in chips and picker

**Files:**
- Modify: `frontend/src/lib/pantry.ts`, `frontend/src/components/PantryForm.tsx:38-53` and the chip list, `frontend/src/components/IngredientPicker.tsx:80`
- Create: `frontend/src/lib/usePantrySuggestions.ts`
- Test: `frontend/tests/pantry.test.ts`

**Interfaces:**
- Produces (`pantry.ts`):
  - `pantryName(name: string): string`
  - `suggestionNames(names: string[], chosen: Set<string>): string[]` — maps `pantryName`, drops empties and names whose lowercase is in `chosen`, dedups case-insensitively keeping first, keeps order, caps at 6.
- Produces (`usePantrySuggestions.ts`): `usePantrySuggestions(value: string, chosen: Set<string>): { names: string[]; term: string; ghost: Ghost | null }` — in this task `ghost` is always `null` (Task 2 fills it). Owns the `useDeferredValue(currentTerm(value))` + `useQuery` currently in `PantryForm` (same key, `enabled` and `staleTime`). The query's `queryFn` returns `{ term, items }` so `term` reports which term the data belongs to.

- [ ] **Step 1: Write the failing tests** in `tests/pantry.test.ts`:

  ```ts
  test('pantry names drop everything after the first comma', () => {
    assert.equal(pantryName('Broccoli, raw'), 'Broccoli')
    assert.equal(pantryName('Pork, fresh, belly, raw'), 'Pork')
    assert.equal(pantryName('  Eggs '), 'Eggs')
  })
  test('suggestion names are cleaned, unchosen, unique and capped', () => {
    assert.deepEqual(
      suggestionNames(
        ['Broccoli, raw', 'broccoli, frozen', 'Eggs', 'Broccoli Pieces', ', x', 'A', 'B', 'C', 'D', 'E'],
        new Set(['eggs']),
      ),
      ['Broccoli', 'Broccoli Pieces', 'A', 'B', 'C', 'D'],
    )
  })
  ```

- [ ] **Step 2: Run** `cd frontend && npm test` — Expected: FAIL, `does not provide an export named 'pantryName'`.

- [ ] **Step 3: Implement** the two helpers, the hook, and wire `PantryForm`: chips render `names` (key and label = name, click → existing `addIngredient(name)`); delete the inline query/filter. In `IngredientPicker.tsx`, `displayName` applies `pantryName` before `stripNoteParens`.

- [ ] **Step 4: Verify** `cd frontend && npm test && npm run lint && npm run typecheck && npx fallow audit --base master` — Expected: tests pass, no lint/type errors, audit `✓ No issues`.

- [ ] **Step 5: Browser check** (dev servers running): type `eggs, brocoli` in `/finder` → chips include `Broccoli` once and no name contains a comma; click it → input reads `eggs, Broccoli`. Open Browse ingredients → no entry contains a comma; picking one inserts that exact label and shows it selected.

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/src/lib/pantry.ts frontend/tests/pantry.test.ts frontend/src/lib/usePantrySuggestions.ts frontend/src/components/PantryForm.tsx frontend/src/components/IngredientPicker.tsx
  git commit -m "feat(web): add only the part of an ingredient name before its comma"
  ```

---

### Task 2: Ghost text with Tab to accept

**Files:**
- Modify: `frontend/src/lib/pantry.ts`, `frontend/src/lib/usePantrySuggestions.ts`, `frontend/src/components/PantryForm.tsx`
- Create: `frontend/src/components/GhostInput.tsx`
- Test: `frontend/tests/pantry.test.ts`

**Interfaces:**
- Consumes: `pantryName`, `suggestionNames`, `usePantrySuggestions` (Task 1).
- Produces (`pantry.ts`):
  ```ts
  export type Ghost =
    | { kind: 'continue'; name: string; rest: string }
    | { kind: 'replace'; name: string }
  export function ghostFor(term: string, names: string[]): Ghost | null
  ```
  Rules (case-insensitive): empty term → `null`; first name that starts with the term and is longer → `continue` with `rest = name.slice(term.length)`; else if no name contains the term and `names` is non-empty → `replace` with `names[0]`; else `null`.
- Produces (`GhostInput.tsx`): `GhostInput(props: InputHTMLAttributes<HTMLInputElement> & { value: string; onValueChange: (value: string) => void; ghost: Ghost | null; onAccept: (name: string) => void; ghostClassName: string })`. `ghostClassName` carries the overlay's padding/font/colour so it lines up with each input.

- [ ] **Step 1: Write the failing tests** in `tests/pantry.test.ts`:

  ```ts
  test('ghost continues a name the term starts', () => {
    assert.deepEqual(ghostFor('BROC', ['Broccoli', 'Broccoli Pieces']), { kind: 'continue', name: 'Broccoli', rest: 'coli' })
  })
  test('ghost replaces a corrected typo', () => {
    assert.deepEqual(ghostFor('brocoli', ['Broccoli']), { kind: 'replace', name: 'Broccoli' })
  })
  test('no ghost when names only contain the term', () => {
    assert.equal(ghostFor('flour', ['Cornflour', 'Oat flour']), null)
  })
  test('no ghost for an empty term, a finished name or no names', () => {
    assert.equal(ghostFor('', ['Broccoli']), null)
    assert.equal(ghostFor('broccoli', ['Broccoli']), null)
    assert.equal(ghostFor('brocoli', []), null)
  })
  ```

- [ ] **Step 2: Run** `cd frontend && npm test` — Expected: FAIL, no export `ghostFor`.

- [ ] **Step 3: Implement** `ghostFor`; in the hook return `ghost = data.term === currentTerm(value) ? ghostFor(currentTerm(value), names) : null`.

- [ ] **Step 4: Implement `GhostInput`.** A `relative` wrapper (taking the input's flex sizing: `min-w-0 flex-1` for compact, `w-full` for hero) holds the input and, after it, an `aria-hidden` overlay `pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre` + `ghostClassName`, containing `<span className="invisible">{value}</span>` then the faded part: `rest` for `continue`, `' → ' + name` for `replace`. State: `focused` (onFocus/onBlur), `overflowing` (set in the change handler from `event.currentTarget.scrollWidth > event.currentTarget.clientWidth`), `dismissedAt: string | null` (Escape sets it to `value`; ghost hidden while `value === dismissedAt`). Keys, only when the ghost is visible: Tab without Shift, or ArrowRight with `selectionStart === value.length` → `preventDefault()` and `onAccept(ghost.name)`; Escape → dismiss. In `PantryForm`, replace both `<input>`s with `GhostInput`, `onAccept={addIngredient}`; `ghostClassName` = compact `px-5 text-body text-heat/50`, hero `py-1 font-display text-poster text-heat/50`.

- [ ] **Step 5: Verify** `cd frontend && npm test && npm run lint && npm run typecheck && npm run build && npx fallow audit --base master` — Expected: all pass, audit `✓ No issues`.

- [ ] **Step 6: Browser check** on `/finder` and `/` (dev servers running):
  1. Type `eggs, broc` → overlay shows `coli` aligned right after `broc`; Tab → input `eggs, Broccoli`, focus stays in the input.
  2. Type `brocoli` → overlay shows ` → Broccoli`; → with caret at end → input `Broccoli`.
  3. Empty input, press Tab → focus moves to the next control (no `preventDefault`).
  4. Type `broc`, press Escape → ghost gone; type `c` → ghost back.
  5. With the suggestions request delayed 800 ms, type `bro`, wait for its ghost, then type `ccx` quickly → no ghost shows for `broccx` until its own data arrives.
  6. On `/` hero, `broc` → ghost aligned in the poster font.

- [ ] **Step 7: Commit**

  ```bash
  git add frontend/src/lib/pantry.ts frontend/tests/pantry.test.ts frontend/src/lib/usePantrySuggestions.ts frontend/src/components/GhostInput.tsx frontend/src/components/PantryForm.tsx
  git commit -m "feat(web): show the top ingredient suggestion as ghost text; Tab accepts"
  ```
