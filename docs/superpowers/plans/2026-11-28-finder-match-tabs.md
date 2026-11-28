# Finder Match Tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the pantry finder into "Any of my ingredients" and "All of my ingredients" tabs, both ranked by fewest ingredients still to buy.

**Architecture:** `find_recipes` ranks every hit once by (to buy, share, name), then returns both tab counts and the requested tab's page. The finder endpoint takes `mode` and returns `any_count`/`all_count`. `FinderPage` renders the tabs from the URL's `mode` parameter.

**Tech Stack:** Django + django-ninja, React + TypeScript + TanStack Query, openapi-typescript.

**Spec:** `docs/superpowers/specs/2026-11-28-finder-match-tabs-design.md`

## Global Constraints

- Tab labels exactly: `Any of my ingredients`, `All of my ingredients`.
- Order in both tabs: `to_buy` ascending, `pantry_coverage` descending, `recipe.name.casefold()` ascending. No nutrition term.
- `to_buy = total_ingredients - matched_ingredients`.
- All tab membership: `len(hit.matched) == len(pantry_terms(raw))`.
- URL: `mode=all` selects the All tab; absent or anything else in the URL means Any. API `mode` is `Literal["any", "all"]`, default `"any"`.
- `FinderOut.count` equals the requested mode's count (pagination reads it).
- Backend tests: `uv run --no-sync python backend/manage.py test recipes --verbosity 1` from repo root. Frontend: `npm run lint && npm run typecheck && npm run build` in `frontend/`.

## Review Focus

1. A pantry term no recipe uses: All tab is empty with `all_count == 0`, Any tab still lists the others. (Task 1 test.)
2. Unknown `mode` value: API answers 422, not a silent Any. (Task 1 test.)
3. A recipe that is 1 ingredient short but has no nutrition panel ranks above a 2-short recipe that has one. (Task 1 test.)
4. Switching tab while on page 3 of Any lands on page 1 of All. (Task 2, checked by reading the handler; no frontend test runner.)
5. One ingredient line matches only the first pantry term it touches (`finder.py` breaks after the first term), so "chicken, chicken breast" against a recipe with one "chicken breast" line does not count as all. Existing behaviour, kept; the reviewer confirms it is unchanged rather than fixing it.

---

### Task 1: Backend ranking, modes and counts

**Files:**
- Modify: `backend/recipes/finder.py` (`FinderHit`, `find_recipes`)
- Modify: `backend/recipes/routers/recipes.py:61-88` (`find_by_ingredients`)
- Modify: `backend/recipes/schemas.py:134` (`FinderOut`)
- Test: `backend/recipes/tests_api.py`

**Interfaces:**
- Produces:
  - `FinderHit.to_buy -> int` property.
  - `@dataclass FinderResult: any_count: int; all_count: int; items: list[FinderHit]; unmatched: list[str]` in `finder.py`.
  - `find_recipes(recipes, raw_ingredients, page=1, page_size=20, mode="any") -> FinderResult`. Empty pantry returns `FinderResult(0, 0, [], [])`.
  - API: `GET /recipes/finder?mode=any|all`; `FinderOut.any_count: int`, `FinderOut.all_count: int`.

- [ ] **Step 1: Write the failing tests** in `ApiTests`. Fixture `Test Cake` uses Flour and Sugar, so pantry `egg, oil` never touches it.

```python
def _recipe_with(self, name, ingredient_names, nutrition=False):
    recipe = Recipe.objects.create(name=name, servings=1)
    for position, ingredient_name in enumerate(ingredient_names, 1):
        ingredient, _ = Ingredient.objects.get_or_create(name=ingredient_name)
        RecipeIngredient.objects.create(
            recipe=recipe, ingredient=ingredient, quantity_text="1", position=position
        )
    if nutrition:
        Nutrition.objects.create(recipe=recipe, kcal=1, protein_g=1, carbs_g=1, fat_g=1)
    return recipe

def _finder(self, **params):
    return self.client.get("/recipes/finder", query_params=params).json()

def test_finder_ranks_by_fewest_to_buy(self):
    self._recipe_with("Wellington", ["Egg", "Oil", "Beef", "Mushroom"], nutrition=True)
    self._recipe_with("Soup", ["Egg", "Oil", "Broth"])
    self._recipe_with("Omelette", ["Egg"])
    self._recipe_with("Fried Bread", ["Oil", "Bread"])
    payload = self._finder(ingredients="egg, oil")
    self.assertEqual(
        [i["recipe"]["name"] for i in payload["items"]],
        ["Omelette", "Soup", "Fried Bread", "Wellington"],
    )
    self.assertEqual((payload["count"], payload["any_count"], payload["all_count"]), (4, 4, 2))

def test_finder_all_mode_needs_every_ingredient(self):
    self._recipe_with("Wellington", ["Egg", "Oil", "Beef", "Mushroom"], nutrition=True)
    self._recipe_with("Soup", ["Egg", "Oil", "Broth"])
    self._recipe_with("Omelette", ["Egg"])
    payload = self._finder(ingredients="egg, oil", mode="all")
    self.assertEqual([i["recipe"]["name"] for i in payload["items"]], ["Soup", "Wellington"])
    self.assertEqual((payload["count"], payload["any_count"], payload["all_count"]), (2, 3, 2))

def test_finder_all_mode_empty_when_an_ingredient_is_unused(self):
    self._recipe_with("Omelette", ["Egg"])
    payload = self._finder(ingredients="egg, dragonfruit", mode="all")
    self.assertEqual((payload["count"], payload["any_count"], payload["all_count"]), (0, 1, 0))
    self.assertEqual(payload["items"], [])
    self.assertEqual(payload["unmatched"], ["dragonfruit"])

def test_finder_rejects_unknown_mode(self):
    response = self.client.get(
        "/recipes/finder", query_params={"ingredients": "egg", "mode": "some"}
    )
    self.assertEqual(response.status_code, 422)
```

"Fried Bread" (have 1 of 2, buy 1, 50%) ranks after "Soup" (2 of 3, buy 1, 67%) by share; "Wellington" (buy 2) ranks last despite its nutrition panel.

- [ ] **Step 2: Run to verify they fail**

Run: `uv run --no-sync python backend/manage.py test recipes.tests_api --verbosity 1`
Expected: FAIL — wrong order (Wellington ranks first today) and `KeyError: 'any_count'`; unknown mode returns 200, not 422.

- [ ] **Step 3: Implement** `to_buy`, `FinderResult`, the new sort key and `mode` in `finder.py`; update the module docstring's ranking sentence and `find_recipes` docstring. In the router add `mode: Literal["any", "all"] = "any"`, pass it, and return `count` (requested mode), `any_count`, `all_count`. Add the two fields to `FinderOut`.

- [ ] **Step 4: Run the full backend suite**

Run: `uv run --no-sync python backend/manage.py test recipes --verbosity 1`
Expected: OK. `test_finder_ranks_partial_matches` and `test_finder_returns_nothing_for_unknown_ingredient` still pass unchanged.

- [ ] **Step 5: Commit**

```bash
git add backend/recipes/finder.py backend/recipes/routers/recipes.py backend/recipes/schemas.py backend/recipes/tests_api.py
git commit -m "feat(finder): rank by ingredients to buy and add an all-ingredients mode"
```

### Task 2: Finder tabs

**Files:**
- Modify: `frontend/openapi.json`, `frontend/src/api/schema.d.ts` (regenerated)
- Modify: `frontend/src/api/client.ts:105` (`getFinder`, `FinderQuery`)
- Modify: `frontend/src/pages/FinderPage.tsx`

**Interfaces:**
- Consumes: `mode` query param, `FinderOut.any_count`, `FinderOut.all_count` (Task 1).
- Produces: `export type FinderMode = 'any' | 'all'` in `client.ts`; `FinderQuery.mode?: FinderMode` passed through as `mode`.

- [ ] **Step 1: Regenerate types**

Run: `uv run --no-sync python backend/manage.py dump_openapi && (cd frontend && npm run api:types)`
Expected: `schema.d.ts` gains `any_count`, `all_count` and the `mode` query param.

- [ ] **Step 2: Write the failing use.** In `FinderPage` read `const mode: FinderMode = params.get('mode') === 'all' ? 'all' : 'any'`, add `mode` to the query key and to `getFinder({ ingredients, mode, page, pageSize })`, and import `FinderMode`.

Run: `cd frontend && npm run typecheck`
Expected: FAIL — `FinderMode` not exported / `mode` not in `FinderQuery`.

- [ ] **Step 3: Implement.**
  - `client.ts`: `FinderMode`, `mode` on `FinderQuery`, sent as `mode`.
  - `FinderPage`: a tab row above the result heading, two buttons with `role="tab"` inside `role="tablist"`, `aria-selected` on the active one, labels `Any of my ingredients (${any_count})` and `All of my ingredients (${all_count})`. Selecting a tab writes `mode` (`all`, or deletes the key for any) and deletes `page`.
  - Empty All tab (`mode === 'all'` and no items): `EmptyState` titled "No recipe uses all of them." whose body has a button that switches to the Any tab. The Any tab keeps today's empty state.

- [ ] **Step 4: Run frontend checks**

Run: `cd frontend && npm run lint && npm run typecheck && npm run build`
Expected: all succeed.

- [ ] **Step 5: Commit**

```bash
git add frontend/openapi.json frontend/src
git commit -m "feat(web): add any/all ingredient tabs to the finder"
```
