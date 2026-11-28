# Nutrition Filter Uncertainty Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Calorie/protein filters on `GET /recipes/` treat lower-bound panels as floors, keep no-panel recipes visible, flag uncertain matches, and order filtered results by panel tier then name.

**Architecture:** A new backend module `recipes/nutrition_filters.py` owns the tier rule (as a SQL expression for ordering and a Python function for output) and applies the filter rules as queryset filters plus boolean flag annotations. `list_recipes` calls it; `RecipeListOut` resolves `nutrition_tier` and `nutrition_flags` from the object. The frontend regenerates its API types and renders one badge per flag in `RecipeListItem`, worded with the active limits.

**Tech Stack:** Django ORM (`Case`/`When`/`Q`/`F`), django-ninja schemas and pagination, React + TypeScript, openapi-typescript.

**Spec:** `docs/superpowers/specs/2026-11-28-nutrition-filter-uncertainty-design.md`

## Global Constraints

- Tiers: `full`, `lower_bound`, `unknown`; order rank 0, 1, 2.
- `full` = panel exists and (`method == "source"` or `lines_used >= lines_total`); `lower_bound` = panel exists and `lines_used < lines_total` and method is not `source`; `unknown` = no panel.
- Flag codes, in this output order: `kcal-may-exceed`, `kcal-may-fall-short`, `protein-may-exceed`, `protein-may-fall-short`, `unknown`.
- With no nutrition filter: order by `name` only, `nutrition_flags == []`, `nutrition_tier` still returned.
- Filter and ordering stay in the database (pagination is 20 per page).
- Weak-estimate full panels get no flag.
- Backend tests: `uv run --no-sync python backend/manage.py test recipes --verbosity 1` from repo root. Frontend checks: `npm run lint && npm run typecheck && npm run build` in `frontend/`.

## Review Focus

1. Pagination across the tier boundary: page 2 must continue the tier order, not restart it. (Test in Task 1.)
2. Lower bound exactly equal to a max: kept and flagged `may-exceed` (true value can only be higher). Exactly equal to a min: kept, no flag. (Task 1.)
3. Lower bound below a min with a max on the same nutrient: both `may-fall-short` and `may-exceed`. (Task 1.)
4. Unfiltered list: alphabetical, no flags, tier present — including for recipes with no panel. (Task 1.)
5. Detail endpoint (`RecipeDetailOut` subclasses `RecipeListOut`) still serialises without the annotations. (Task 1.)

---

### Task 1: Backend tiers, filter rules and flags

**Files:**
- Create: `backend/recipes/nutrition_filters.py`
- Modify: `backend/recipes/routers/recipes.py:24-62` (`list_recipes`)
- Modify: `backend/recipes/schemas.py:83` (`RecipeListOut`)
- Test: `backend/recipes/tests_api.py`

**Interfaces:**
- Produces:
  - `TIERS: tuple[str, ...] = ("full", "lower_bound", "unknown")` (index = rank)
  - `FLAG_CODES: tuple[str, ...]` as in Global Constraints
  - `nutrition_tier(recipe: Recipe) -> str` — Python rule, reads `recipe.nutrition` if present.
  - `apply_nutrition_filters(recipes: QuerySet[Recipe], *, kcal_min=None, kcal_max=None, protein_min=None, protein_max=None) -> QuerySet[Recipe]` — filters, annotates one boolean per flag as `flag_<code with - replaced by _>` (e.g. `flag_kcal_may_exceed`), and orders `(tier_rank, name)` when any limit is set, else `name`.
  - `nutrition_flags(recipe: Recipe) -> list[str]` — codes whose annotation is truthy, in `FLAG_CODES` order; `[]` when annotations are absent.
  - API: `RecipeListOut.nutrition_tier: str`, `RecipeListOut.nutrition_flags: list[str]`.

Filter rules per nutrient (field `kcal` or `protein_g`), lower bound = tier 1:

| Tier | `max` | `min` |
|---|---|---|
| full | keep if `v <= max` | keep if `v >= min` |
| lower_bound | keep if `v <= max`, flag may-exceed | keep; flag may-fall-short if `v < min` |
| unknown | keep, flag `unknown` | keep, flag `unknown` |

So the `max` filter is `Q(nutrition__isnull=True) | Q(<field>__lte=max)` for every tier, and the `min` filter is `Q(nutrition__isnull=True) | Q(tier_rank=1) | Q(<field>__gte=min)`.

- [ ] **Step 1: Write the failing tests** in `ApiTests` (`tests_api.py`). Add a helper `_panel(name, kcal, protein, used, total, method="computed")` creating a `Recipe(servings=1)` plus `Nutrition(carbs_g=0, fat_g=0, ...)`. Fixture `Test Cake` is full (250 kcal, 3 g, lines 0/0 → full because `0 >= 0`).

```python
def test_nutrition_filter_keeps_uncertain_recipes_flagged(self):
    self._panel("Bean Wrap", 149, 8, used=8, total=11)     # lower bound
    self._panel("Big Stew", 500, 30, used=5, total=10)     # lower bound over max
    self._panel("Lentil Soup", 320, 18, used=6, total=6)   # full
    Recipe.objects.create(name="Pickled Beets", servings=4)
    items = self.client.get("/recipes/", query_params={"kcal_max": 400}).json()["items"]
    self.assertEqual(
        [(i["name"], i["nutrition_tier"], i["nutrition_flags"]) for i in items],
        [
            ("Lentil Soup", "full", []),
            ("Test Cake", "full", []),
            ("Bean Wrap", "lower_bound", ["kcal-may-exceed"]),
            ("Pickled Beets", "unknown", ["unknown"]),
        ],
    )

def test_nutrition_min_filter_on_lower_bound(self):
    self._panel("Chili", 400, 30, used=7, total=9)   # meets min already
    self._panel("Wrap", 300, 12, used=7, total=9)    # may fall short
    self._panel("Salad", 180, 10, used=4, total=4)   # full, fails
    items = self.client.get("/recipes/", query_params={"protein_min": 25}).json()["items"]
    self.assertEqual(
        [(i["name"], i["nutrition_flags"]) for i in items],
        [("Chili", []), ("Wrap", ["protein-may-fall-short"])],
    )

def test_nutrition_filter_boundaries_on_lower_bound(self):
    self._panel("At Max", 400, 25, used=1, total=2)
    items = self.client.get(
        "/recipes/", query_params={"kcal_max": 400, "protein_min": 25}
    ).json()["items"]
    self.assertEqual(items[0]["nutrition_flags"], ["kcal-may-exceed"])

def test_nutrition_flags_accumulate(self):
    self._panel("Wrap", 300, 12, used=7, total=9)
    items = self.client.get(
        "/recipes/",
        query_params={"kcal_min": 350, "kcal_max": 600, "protein_min": 25},
    ).json()["items"]
    self.assertEqual(
        items[0]["nutrition_flags"],
        ["kcal-may-exceed", "kcal-may-fall-short", "protein-may-fall-short"],
    )

def test_source_panel_counts_as_full(self):
    self._panel("Printed", 200, 10, used=1, total=5, method="source")
    items = self.client.get("/recipes/", query_params={"kcal_max": 400}).json()["items"]
    printed = next(i for i in items if i["name"] == "Printed")
    self.assertEqual((printed["nutrition_tier"], printed["nutrition_flags"]), ("full", []))

def test_unfiltered_list_is_alphabetical_without_flags(self):
    self._panel("Apple Wrap", 149, 8, used=1, total=2)
    Recipe.objects.create(name="Beets", servings=1)
    items = self.client.get("/recipes/").json()["items"]
    self.assertEqual(
        [(i["name"], i["nutrition_tier"], i["nutrition_flags"]) for i in items],
        [("Apple Wrap", "lower_bound", []), ("Beets", "unknown", []), ("Test Cake", "full", [])],
    )

def test_filtered_pagination_continues_tier_order(self):
    for n in range(20):
        self._panel(f"Z Full {n:02}", 100, 5, used=1, total=1)
    self._panel("A Partial", 100, 5, used=1, total=2)
    page2 = self.client.get(
        "/recipes/", query_params={"kcal_max": 400, "page": 2}
    ).json()["items"]
    self.assertEqual([i["name"] for i in page2], ["Z Full 19", "A Partial"])

def test_recipe_detail_reports_tier(self):
    payload = self.client.get(f"/recipes/{self.recipe.id}").json()
    self.assertEqual((payload["nutrition_tier"], payload["nutrition_flags"]), ("full", []))
```

Also edit `test_filter_recipes_by_nutrition`: the first request (`kcal_max=300, protein_min=20`) now returns `["Lean Salad", "Unrated Soup"]`, and the second request now returns `["Lean Salad", "Test Cake", "Unrated Soup"]` with `Unrated Soup` last; replace the comment with `# Recipes without a panel stay visible, last, flagged unknown.`

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run --no-sync python backend/manage.py test recipes.tests_api --verbosity 1`
Expected: FAIL — `KeyError: 'nutrition_tier'` and the updated unrated-soup assertion.

- [ ] **Step 3: Implement `backend/recipes/nutrition_filters.py`** with the Interfaces above. The tier SQL expression is a `Case` annotated as `tier_rank` (`When(nutrition__isnull=True, then=2)`, `When(nutrition__method="source", then=0)`, `When(nutrition__lines_used__lt=F("nutrition__lines_total"), then=1)`, default 0). Flag annotations are `Case(When(<condition>, then=Value(True)), default=Value(False), output_field=BooleanField())`, added only for limits that are set (`unknown` when any limit is set). Module docstring states why a lower bound can only be too low.

- [ ] **Step 4: Wire it in.** In `list_recipes`, replace the four nutrition `filter` calls and the `.order_by("name")` with `apply_nutrition_filters(...)` applied last. In `RecipeListOut` add `nutrition_tier: str` and `nutrition_flags: list[str]` with `resolve_nutrition_tier`/`resolve_nutrition_flags` static resolvers calling the module functions.

- [ ] **Step 5: Run the full backend suite**

Run: `uv run --no-sync python backend/manage.py test recipes --verbosity 1`
Expected: OK, all tests pass. Also `uv run --no-sync python backend/manage.py makemigrations --check --dry-run` → `No changes detected`.

- [ ] **Step 6: Commit**

```bash
git add backend/recipes/nutrition_filters.py backend/recipes/routers/recipes.py backend/recipes/schemas.py backend/recipes/tests_api.py
git commit -m "feat(api): treat lower-bound panels as floors in nutrition filters"
```

### Task 2: API types and list badges

**Files:**
- Modify: `frontend/openapi.json`, `frontend/src/api/schema.d.ts` (regenerated)
- Modify: `frontend/src/api/client.ts` (export `NutritionLimits`)
- Modify: `frontend/src/lib/nutrition.ts` (flag copy)
- Modify: `frontend/src/components/RecipeListItem.tsx`
- Modify: `frontend/src/pages/RecipesPage.tsx:100-125, 325`

**Interfaces:**
- Consumes: `RecipeListOut.nutrition_tier: string`, `RecipeListOut.nutrition_flags: string[]` (Task 1).
- Produces:
  - `export type NutritionLimits = Pick<RecipeQuery, 'kcalMin' | 'kcalMax' | 'proteinMin' | 'proteinMax'>` in `client.ts`.
  - `export function nutritionFlagLabel(code: string, limits: NutritionLimits): string | null` in `lib/nutrition.ts`, exact copy:
    - `kcal-may-exceed` → `May exceed ${kcalMax} kcal`
    - `kcal-may-fall-short` → `May be under ${kcalMin} kcal`
    - `protein-may-exceed` → `May exceed ${proteinMax} g protein`
    - `protein-may-fall-short` → `May be under ${proteinMin} g protein`
    - `unknown` → `Nutrition unknown`
    - any other code → `null` (not rendered)
  - `RecipeListItem` prop `limits?: NutritionLimits`; badges render only when `limits` is given.

- [ ] **Step 1: Regenerate types** (repo root, then `frontend/`)

Run: `uv run --no-sync python backend/manage.py dump_openapi && (cd frontend && npm run api:types)`
Expected: `schema.d.ts` diff adds `nutrition_tier` and `nutrition_flags` to `RecipeListOut`.

- [ ] **Step 2: Write the failing use.** In `RecipesPage.tsx` build `const limits: NutritionLimits = { kcalMin: ..., kcalMax: ..., proteinMin: ..., proteinMax: ... }` from the existing expressions (the `> KCAL.min ? … : undefined` ones), spread it into `getRecipes({...})`, and pass `limits={limits}` to `<RecipeListItem>` at line 325. Leave `HomePage` unchanged (no limits, no badges).

Run: `cd frontend && npm run typecheck`
Expected: FAIL — `NutritionLimits` not exported / `limits` not a prop of `RecipeListItem`.

- [ ] **Step 3: Implement** `NutritionLimits`, `nutritionFlagLabel`, and the badges in `RecipeListItem`: after the kcal/protein span, one `<span>` per non-null label, styled like the facet text (`text-small text-muted-field` with the same hover classes). The kcal/protein span shows only when `recipe.nutrition` exists, as now.

- [ ] **Step 4: Run frontend checks**

Run: `cd frontend && npm run lint && npm run typecheck && npm run build`
Expected: all three succeed with no errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/openapi.json frontend/src
git commit -m "feat(web): mark uncertain recipes under nutrition filters"
```
