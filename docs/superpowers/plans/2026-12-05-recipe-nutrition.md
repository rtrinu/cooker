# Recipe Nutrition Ranges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every recipe gets a calculated figure or an honest estimated range, built on ingredient links a person has reviewed, switched on publicly only when coverage and accuracy pass.

**Architecture:** A new range engine sits beside the existing `nutrition.compute` pipeline and reuses its parsing and gram conversion. Ingredient → USDA links move into an `IngredientLink` table fed by a stricter matcher and confirmed in a Django admin queue. Recipe panels gain low/high values; the API serves them behind `NUTRITION_RANGES_LIVE`, and the frontend renders ranges when the flag is on.

**Tech Stack:** Django 5 + Django Ninja, SQLite, React 19 + Vite + TS, node:test, Playwright check scripts.

**Spec:** `docs/superpowers/specs/2026-12-05-recipe-nutrition-design.md`

## Global Constraints

- Card shows `540 kcal · calculated`, `480–590 kcal · estimated`, or `not enough data` (exact copy; en dash between numbers).
- Too wide: whole-dish kcal `high > 1.3 × low` → `insufficient`.
- Filters: max limits test per-serving `high`, min limits test per-serving `low`; `insufficient` excluded whenever any nutrition limit is set.
- Launch gate: reviewed (or negligible) links cover ≥ 80 % of estimated calories AND ≥ 90 % of printed kcal fall inside our ranges AND median kcal range width ≤ 25 %. Setting `NUTRITION_RANGES_LIVE` defaults to off; flipping it is manual.
- With the flag off, every existing API field and the current frontend display are unchanged.
- `servings = 1` with whole-dish weight > 700 g takes the estimated-servings path.
- Existing `aliases.json` links seed as `auto`, never `reviewed`.
- Never hand-edit `frontend/src/landing/engine.js` or `landing.css`; regenerate (see `docs/design/landing-2026-11-30/port/README.md`).
- Run backend tests with `cd backend && DJANGO_SECRET_KEY=dev uv run --no-sync python manage.py test recipes`.
- Frontend gate: `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`.

**Builder deviation from the spec (recorded in the spec in Task 2):** links are keyed by the line's current `Ingredient` row, not by card-name text. Unlinked card rows still exist (1,455 of them); alias-linked lines already point at USDA rows, whose link starts as `auto` to itself. Reviewed links export to `backend/recipes/data/reviewed_links.json`, not `aliases.json`, because `rematch_ingredients` deletes rows named in `aliases.json`.

## Review Focus

1. A recipe whose lines are all negligible (salt, water) must be `insufficient`, never `0 kcal · calculated`. → Task 3 test `test_all_negligible_is_insufficient`.
2. Printed amount ranges ("2-3 cups") must widen grams to `quantity.low`..`quantity.high`, not use the midpoint. → Task 3 test `test_printed_range_widens_grams`.
3. Re-running `link_ingredients` after a review must never overwrite `reviewed`, `negligible` or `rejected` links. → Task 2 test `test_relink_keeps_reviewed`.
4. With the flag off, reviewing a link changes nothing in `NutritionOut`'s existing fields. → Task 6 test `test_flag_off_keeps_old_fields`.
5. A reviewed link whose target row was deleted or renamed on import must not crash export/import; it is skipped with a warning. → Task 2 test `test_import_skips_missing_target`.

---

### Task 1: Estimate rules data

**Files:**
- Create: `backend/recipes/estimate_rules.py`
- Test: `backend/recipes/tests_ranges.py`

**Interfaces:**
- Produces:
  - `NEGLIGIBLE_KCAL_CAP: float = 5.0` (kcal a negligible line may add to `high`)
  - `is_negligible(name: str, context: str = "") -> bool` — salt, pepper (black/white, not bell), water, ice, baking soda/powder, vinegar under 2 tbsp is NOT included; dried herbs and ground spices; "to taste"/"pinch"/"dash" of any seasoning.
  - `AmountRule(name: str, pattern: re.Pattern, grams_low: float | None, grams_high: float | None, share_low: float | None, share_high: float | None)` frozen dataclass.
  - `amount_rule_for(name: str, context: str) -> AmountRule | None` — rules, first match wins:
    - `frying oil`: `for (deep[- ])?frying|to fry` → share of the listed oil absorbed 0.10–0.20; with no amount, 15–45 g.
    - `greasing`: `for greasing|grease the|for the pan|to coat the pan` → 0–14 g.
    - `garnish`: `for garnish|to garnish|to serve` → 0–10 g.
  - `STANDARD_MARGIN = 0.15`, `AMBIGUOUS_MARGIN = 0.10` (± share applied to grams).
  - `Portion(low_g: float, high_g: float)`; `portion_for(title: str) -> Portion` — keyword table: bread/loaf 40–60, cookie/biscuit/muffin 30–60, cake/pie/tart 80–130, soup/stew/chili 300–450, salad 150–300, sauce/dressing/dip 30–60, drink/smoothie/punch 240–360; default (main) 280–420.

- [ ] **Step 1: Write failing tests** in `tests_ranges.py` (`SimpleTestCase`):
  - `test_negligible_names`: `is_negligible("salt")`, `("Kosher salt")`, `("water")`, `("black pepper")`, `("dried oregano")` are True; `("red bell pepper")`, `("butter")`, `("olive oil")`, `("sugar")` are False; `is_negligible("chili powder", "to taste")` True.
  - `test_amount_rules`: `amount_rule_for("vegetable oil", "for deep frying").name == "frying oil"`; share 0.10/0.20; `amount_rule_for("butter", "for greasing the pan").grams_high == 14`; `amount_rule_for("butter", "melted") is None`.
  - `test_portions`: `portion_for("Chicken Curry Casserole") == Portion(280, 420)`; `portion_for("Banana Bread") == Portion(40, 60)`; `portion_for("Black Bean Soup") == Portion(300, 450)`.
- [ ] **Step 2: Run** `... manage.py test recipes.tests_ranges` → FAIL (ImportError).
- [ ] **Step 3: Implement** `estimate_rules.py` with the values above; module docstring says every value is a stated kitchen rule shown to readers by name.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): estimate rules for negligible lines, amounts and portions`.

### Task 2: Ingredient links and matcher

**Files:**
- Create: `backend/recipes/links.py`, `backend/recipes/management/commands/link_ingredients.py`, `backend/recipes/management/commands/export_links.py`, `backend/recipes/data/reviewed_links.json` (starts `[]`), migration `0016_ingredientlink.py`
- Modify: `backend/recipes/models.py` (new model), `docs/superpowers/specs/2026-12-05-recipe-nutrition-design.md` (note the keying deviation under "Calls made by the designer")
- Test: `backend/recipes/tests_links.py`

**Interfaces:**
- Produces model `IngredientLink`:
  - `source = OneToOneField(Ingredient, related_name="link", on_delete=CASCADE)`
  - `target = ForeignKey(Ingredient, null=True, blank=True, related_name="linked_from", on_delete=SET_NULL)`
  - `status = CharField(choices auto|reviewed|rejected|negligible, default "auto", db_index=True)`
  - `score = FloatField(default 0)`, `candidates = JSONField(default=list)` — `[{"id": int, "name": str, "score": float}]`, best first, ≤ 5
  - `kcal_impact = FloatField(default 0)` (estimated kcal across all lines using `source`)
  - `reviewed_by = CharField(max_length=150, blank=True)`, `reviewed_at = DateTimeField(null=True, blank=True)`
- Produces in `links.py`:
  - `Candidate(ingredient: Ingredient, score: float)` namedtuple
  - `rank_candidates(name: str, index: IngredientIndex, limit: int = 5) -> list[Candidate]` — reuses `matching.IngredientIndex` pools; score = token-set/jaccard as `IngredientIndex.match`, × 0.5 when the candidate contains a trap word the card lacks (`meatless`, `babyfood`, `imitation`, `substitute`, `dried`/`dehydrated`/`powder`/`frozen` vs a card without them, `flour` vs card without it), × 1.1 (cap 1.0) when head nouns agree. Never returns nutritionless rows.
  - `link_ingredient(ingredient: Ingredient, index: IngredientIndex) -> IngredientLink` — create/refresh an `auto` link; leaves non-`auto` links untouched (only refreshes `candidates` and `kcal_impact`). If `ingredient` itself carries nutrition, its first candidate is itself with score 1.0.
  - `kcal_impact_for(ingredient: Ingredient, target: Ingredient | None) -> float` — sum over its `RecipeIngredient` lines of target kcal for the line's grams (via `units.resolve_grams` on the target); 0 when unresolvable.
  - `export_reviewed(path: Path) -> int` and `import_reviewed(path: Path) -> tuple[int, list[str]]` — JSON list of `{"source": name, "target": name | null, "status": str, "reviewed_by": str, "reviewed_at": iso}`; import matches by exact `Ingredient.name`, returns (applied, warnings), skips missing source/target with a warning.
- Command `link_ingredients [--dry-run]`: `import_reviewed(data/reviewed_links.json)` first, then `link_ingredient` for every ingredient used by a `RecipeIngredient`; prints counts per status.
- Command `export_links`: writes reviewed/negligible/rejected links to `data/reviewed_links.json`.

- [ ] **Step 1: Write failing tests** (`TestCase`, build tiny fixtures: card rows "Chicken" (no nutrition), USDA rows "Chicken, meatless" and "Chicken, broilers or fryers, breast, meat only, raw" with `IngredientNutrition`, "Cheese, cheddar"):
  - `test_trap_word_ranks_below_real_food`: top candidate for "Chicken" is the broilers row; "meatless" scores lower.
  - `test_never_suggests_nutritionless_rows`.
  - `test_existing_usda_line_links_to_itself_as_auto`: a line already on "Cheese, cheddar" → link target itself, status `auto`, score 1.0.
  - `test_relink_keeps_reviewed`: set status `reviewed` with target X, rerun `link_ingredient` → target still X, status `reviewed`, candidates refreshed.
  - `test_export_import_roundtrip`: export a reviewed link, delete the link row, import → link restored as `reviewed` with same target.
  - `test_import_skips_missing_target`: JSON names a target that doesn't exist → `applied == 0`, one warning, no exception.
  - `test_kcal_impact_sums_lines`: two lines "200 g" of a 100 kcal/100 g target → 400.
- [ ] **Step 2: Run** `... test recipes.tests_links` → FAIL.
- [ ] **Step 3: Implement** model + migration (`makemigrations recipes`), `links.py`, both commands; add the deviation note to the spec.
- [ ] **Step 4: Run** → PASS; also run full `recipes` tests → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): ingredient links with a stricter matcher and review export`.

### Task 3: Range engine

**Files:**
- Create: `backend/recipes/nutrition_ranges.py`
- Test: `backend/recipes/tests_ranges.py` (extend)

**Interfaces:**
- Consumes: Task 1 rules; Task 2 `IngredientLink` (via `ingredient.link`); `units.parse_quantity`, `units.resolve_grams`, `nutrition.best_nutrition`, `nutrition.scale_nutrients`, `models.NUTRIENT_FIELDS`.
- Produces:
  - `Span = tuple[float, float]`; `Nutrients = dict[str, Span]` over `NUTRIENT_FIELDS`.
  - `LineRange(ingredient: str, quantity: str, state: str, rule: str, grams: Span | None, nutrients: Nutrients)` frozen dataclass; `state` ∈ `calculated | estimated | negligible | blocked`; `rule` is a short reader-facing name (`"measured"`, `"standard weight ±15%"`, `"frying oil"`, `"unconfirmed match"`, `"negligible"`, or the blocking reason `"no match"`, `"no amount"`, `"no weight"`).
  - `line_range(ingredient: Ingredient, quantity_text: str, context: str) -> LineRange`
  - `RecipeRanges(status: str, dish: Nutrients, serving: Nutrients, servings: Span, servings_estimated: bool, weight_g: Span, lines: tuple[LineRange, ...])`; `status` ∈ `calculated | estimated | insufficient`.
  - `recipe_ranges(lines: Iterable[tuple[Ingredient, str, str]], servings: int | None, title: str) -> RecipeRanges`

Line resolution, in order:
1. `is_negligible` → `negligible`, nutrients `(0, cap)` with kcal cap `NEGLIGIBLE_KCAL_CAP`, other fields 0.
2. Link: `rejected` or missing link or no target/candidates → `blocked "no match"`. `negligible` link → as step 1.
3. Food: `reviewed` → target's `best_nutrition`, exact. `auto` → candidates with `score ≥ top − 0.15`; per-100 g span = min/max of their values; state at least `estimated`, rule `"unconfirmed match"`.
4. Grams via `resolve_grams` on the target (top candidate for `auto`): stated/USDA measure → exact; `conversion.standard` → ±`STANDARD_MARGIN`; `conversion.ambiguous` → ±`AMBIGUOUS_MARGIN`. Printed range: scale by `quantity.low/amount` and `quantity.high/amount`. `amount_rule_for` overrides: share rules multiply the converted grams; fixed rules apply when there's no amount. No amount and no rule → `blocked "no amount"`; amount but no conversion → `blocked "no weight"`.

Recipe:
- Any `blocked` → `insufficient`. Dish kcal low == 0 → `insufficient`. Dish kcal `high > 1.3 × low` → `insufficient`. Any `estimated` → `estimated`; else `calculated`.
- Servings: given `servings` and not (`servings == 1` and dish weight high > 700) → `(servings, servings)`, not estimated. Else `portion_for(title)`: `servings = (max(1, weight_low / portion.high_g), max(1, weight_high / portion.low_g))`, estimated.
- `serving[f] = (dish[f][0] / servings[1], dish[f][1] / servings[0])`.

- [ ] **Step 1: Write failing tests** (fixtures: reviewed link to a 100 kcal/100 g food with a "cup" measure of 200 g; an `auto` link with two candidates at 100 and 140 kcal/100 g within 0.15 score):
  - `test_measured_reviewed_line_is_exact`: "1 cup" → `calculated`, kcal `(200, 200)`.
  - `test_standard_weight_widens_15_percent`: line whose conversion is standard 100 g → kcal `(85, 115)`.
  - `test_printed_range_widens_grams`: "2-3 cups" → grams `(400, 600)`.
  - `test_unconfirmed_match_spans_candidates`: 100 g on the auto link → kcal `(100, 140)`, rule `"unconfirmed match"`.
  - `test_frying_oil_share`: "2 cups vegetable oil, for frying" (oil reviewed, 884 kcal/100 g, cup 218 g) → grams `(43.6, 87.2)`.
  - `test_rejected_link_blocks`: → recipe `insufficient`.
  - `test_all_negligible_is_insufficient`: lines "1 tsp salt", "2 cups water" → `insufficient`.
  - `test_too_wide_is_insufficient`: dish kcal `(100, 140)` → `insufficient`; `(100, 125)` → `estimated`.
  - `test_estimated_servings_from_weight`: `servings=None`, title "Beef Stew", dish weight `(1500, 1500)` → servings `(3.33…, 5.0)`, `servings_estimated` True.
  - `test_single_serving_suspect_when_heavy`: `servings=1`, weight 900 g → estimated path; weight 400 g → `(1, 1)`.
- [ ] **Step 2: Run** `... test recipes.tests_ranges` → FAIL.
- [ ] **Step 3: Implement** `nutrition_ranges.py`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): range engine for lines, dishes and servings`.

### Task 4: Store ranges and recompute

**Files:**
- Modify: `backend/recipes/models.py` (`Nutrition`, `RecipeIngredient`), `backend/recipes/management/commands/recompute_nutrition.py`
- Create: migration `0017_nutrition_ranges.py`, `backend/recipes/range_store.py`
- Test: `backend/recipes/tests_ranges.py` (extend)

**Interfaces:**
- Consumes: Task 3 `recipe_ranges`.
- Produces:
  - `Nutrition` new fields: `status = CharField(max_length=20, blank=True)` (`""` until ranges computed), `ranges = JSONField(default=dict)` (`{"dish": {f: [lo, hi]}, "serving": {f: [lo, hi]}, "servings": [lo, hi], "servings_estimated": bool, "weight_g": [lo, hi]}`), and indexed filter columns `kcal_low`, `kcal_high`, `protein_low`, `protein_high` (per serving, nullable floats).
  - `RecipeIngredient` new fields: `range_state = CharField(max_length=20, blank=True)`, `range_rule = CharField(max_length=60, blank=True)`.
  - `Nutrition` rows may now exist with zero old-style coverage: old fields (`kcal` … `fiber_g`) are still written by the existing `compute` path; a recipe the old path skipped gets a row with old fields 0, `method="computed"`, `lines_used=0`, and a new `legacy_hidden = BooleanField(default=False)` set True so the flag-off API keeps serving `nutrition: null` for it.
  - `store_ranges(recipe: Recipe) -> RecipeRanges` in `range_store.py` — computes and saves ranges + line states, creating the `Nutrition` row if needed.
  - `recompute_for_ingredients(ingredient_ids: Iterable[int]) -> int` — re-runs `store_ranges` for every recipe using those ingredients; returns count.
- `recompute_nutrition` calls `store_ranges` for every recipe after its existing work.

- [ ] **Step 1: Write failing tests:**
  - `test_store_ranges_writes_filter_columns`: recipe with a 200 kcal calculated line, servings 2 → `kcal_low == kcal_high == 100`, `status == "calculated"`, line `range_state == "calculated"`.
  - `test_store_ranges_insufficient_clears_columns`: blocked line → `status == "insufficient"`, `kcal_low is None`.
  - `test_recompute_for_ingredients_touches_only_users`: two recipes, one uses ingredient X → returns 1.
  - `test_legacy_hidden_for_new_rows`: recipe with no old panel gets a row with `legacy_hidden` True.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** fields, migration, `range_store.py`, command hook.
- [ ] **Step 4: Run** full `recipes` tests → PASS (existing nutrition tests must still pass untouched).
- [ ] **Step 5: Commit** `feat(nutrition): persist ranges and line states`.

### Task 5: Review queue in Django admin

**Files:**
- Modify: `backend/recipes/admin.py`
- Create: `backend/recipes/templates/admin/recipes/ingredientlink/change_list.html` (progress line above the list), `backend/recipes/review.py`
- Test: `backend/recipes/tests_review.py`

**Interfaces:**
- Consumes: Task 2 `IngredientLink`, Task 4 `recompute_for_ingredients`.
- Produces:
  - `review_progress() -> dict` in `review.py`: `{"reviewed": int, "total": int, "kcal_share": float}` — share of summed `kcal_impact` held by `reviewed` + `negligible` links over all links.
  - `IngredientLinkAdmin`: ordering `("-kcal_impact",)`; list filter on `status`; search on `source__name`; list columns: source, examples (first 2 `raw_text` lines), target, status, score, kcal impact, candidates (name + kcal/100 g + protein/100 g); `autocomplete_fields = ["target"]` (register `IngredientAdmin.search_fields` if missing); actions `accept_top` (target = first candidate, `reviewed`), `mark_negligible`, `mark_rejected`; a list filter "Confirm existing links" = `auto` links whose source carries nutrition (sorted first by default via the queue's ordering on `kcal_impact`).
  - `save_model` and each action set `reviewed_by = request.user.get_username()`, `reviewed_at = now()`, then call `recompute_for_ingredients([source ids])`.
  - Change list shows: "Reviewed {reviewed} of {total} names, covering {kcal_share:.0%} of estimated calories."

- [ ] **Step 1: Write failing tests** (admin client with a superuser):
  - `test_queue_orders_by_calorie_impact`: changelist HTML lists the 900-impact link before the 10-impact one.
  - `test_accept_top_reviews_and_recomputes`: post action → status `reviewed`, `reviewed_by` set, recipe `Nutrition.status` updated.
  - `test_progress_line`: one reviewed link with 80 of 100 total impact → page contains "covering 80% of estimated calories".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): admin review queue for ingredient links`.

### Task 6: API, filters and the live switch

**Files:**
- Modify: `backend/backend/config.py`, `backend/backend/settings.py`, `backend/recipes/schemas.py`, `backend/recipes/nutrition_filters.py`, `backend/recipes/routers/recipes.py`, `backend/recipes/api.py` (stats), `frontend/openapi.json`, `frontend/src/api/schema.d.ts`
- Test: `backend/recipes/tests_api.py` (extend)

**Interfaces:**
- Consumes: Task 4 fields.
- Produces:
  - `NUTRITION_RANGES_LIVE = env_bool("NUTRITION_RANGES_LIVE")` in `backend/backend/config.py` (beside `DEBUG`), imported into `settings.py` like the others.
  - `NutritionRangesOut(Schema)`: `live: bool`, `status: str`, `dish: dict[str, list[float]]`, `serving: dict[str, list[float]]`, `servings: list[float]`, `servings_estimated: bool`.
  - `NutritionOut.ranges: NutritionRangesOut | None` — `None` when the row has no `status`. Existing fields unchanged.
  - `RecipeListOut.nutrition` resolves to `None` when flag off and `legacy_hidden` (old behaviour), otherwise the row.
  - `RecipeIngredientOut` gains `range_state: str`, `range_rule: str`.
  - `apply_range_filters(recipes, *, kcal_min, kcal_max, protein_min, protein_max)` in `nutrition_filters.py`: excludes `status != "estimated"/"calculated"` when any limit set; `kcal_max` → `nutrition__kcal_high__lte`, `kcal_min` → `nutrition__kcal_low__gte`, same for protein; orders by name. `list_recipes` uses it when the flag is on, the old `apply_nutrition_filters` when off.
  - `GET /api/recipes/nutrition-hidden?kcal_min&kcal_max&protein_min&protein_max -> {"count": int}`: recipes excluded only for being `insufficient` (flag on), else 0.
  - `StatsOut.nutrition_live: bool`.

- [ ] **Step 1: Write failing tests:**
  - `test_flag_off_keeps_old_fields`: with a recipe whose ranges changed, `GET /api/recipes/slug/x` old fields equal the stored old values and `nutrition.ranges.live is False`.
  - `test_flag_on_max_uses_high`: recipe per-serving kcal `(500, 650)`; `kcal_max=600` excludes it; `kcal_max=700` includes it (`@override_settings(NUTRITION_RANGES_LIVE=True)`).
  - `test_flag_on_min_uses_low`: same recipe, `kcal_min=550` excludes, `kcal_min=450` includes.
  - `test_insufficient_hidden_and_counted`: an insufficient recipe is absent with `kcal_max=600` and `nutrition-hidden` returns `{"count": 1}`.
  - `test_line_states_in_detail`: detail `ingredients[0].range_state == "calculated"`.
- [ ] **Step 2: Run** `... test recipes.tests_api` → FAIL.
- [ ] **Step 3: Implement**; regenerate types: `cd backend && DJANGO_SECRET_KEY=dev uv run --no-sync python manage.py dump_openapi` then `cd frontend && npm run api:types`.
- [ ] **Step 4: Run** backend tests → PASS; `cd frontend && npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): serve ranges behind NUTRITION_RANGES_LIVE`.

### Task 7: Accuracy check and launch readiness

**Files:**
- Modify: `backend/recipes/management/commands/validate_nutrition.py`
- Create: `backend/recipes/management/commands/nutrition_launch_check.py`
- Test: `backend/recipes/tests_review.py` (extend)

**Interfaces:**
- Consumes: Task 3 `recipe_ranges`, Task 5 `review_progress`.
- Produces:
  - `range_accuracy(references) -> dict` in `review.py`: `{"checked": int, "inside": int, "inside_share": float, "median_width": float}`; inside = printed kcal within per-serving kcal span (inclusive); width = `(hi - lo) / ((hi + lo) / 2)`; `insufficient` recipes count as checked and not inside.
  - `validate_nutrition --ranges` prints per-recipe printed kcal vs our span, then the summary.
  - `nutrition_launch_check` prints the three gate numbers against 80 % / 90 % / 25 % and exits 1 if any fails, 0 if all pass. It never changes the setting.

- [ ] **Step 1: Write failing tests:**
  - `test_range_accuracy_counts_inside`: two references, one inside and one outside → `inside_share == 0.5`.
  - `test_launch_check_fails_below_gate`: coverage 0.5 → `call_command` raises `SystemExit(1)` or `CommandError`; stdout names the failing gate.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): range accuracy and launch gate check`.

### Task 8: Frontend display

**Files:**
- Modify: `frontend/src/lib/nutrition.ts`, `frontend/src/components/NutritionFacts.tsx`, `frontend/src/components/RecipeListItem.tsx`, `frontend/src/components/FinderResultCard.tsx`, `frontend/src/pages/RecipesPage.tsx`, `frontend/src/pages/RecipeDetailPage.tsx`
- Test: `frontend/tests/nutritionRanges.test.ts`

**Interfaces:**
- Consumes: Task 6 types (`Nutrition['ranges']`, `range_state`, `range_rule`, `/api/recipes/nutrition-hidden`).
- Produces in `lib/nutrition.ts`:
  - `rangesLive(n: Nutrition | null | undefined): boolean` — `n?.ranges?.live === true`.
  - `kcalLabel(n: Nutrition | null | undefined, basis: 'serving' | 'dish' = 'serving'): string` — `"540 kcal · calculated"`, `"480–590 kcal · estimated"`, `"not enough data"`; rounds to whole kcal; equal rounded ends print one number.
  - `spanText(span: [number, number], unit: string): string` — `"12 g"` or `"10–14 g"`.
  - `type NutritionRanges = NonNullable<Nutrition['ranges']>`; `servingsText(r: NutritionRanges): string` — `"4 servings"` or `"≈3–5 servings (estimated)"`.
- When `rangesLive` is false every component renders exactly as today.
- `NutritionFacts` (live): per-nutrient spans per serving and for the whole dish, the servings line, and "How this was worked out": each ingredient with `calculated` / `estimated (rule)` / `negligible` / `no data (rule)`.
- `RecipesPage` (live, any limit set): note "{count} recipes hidden: not enough data" from `nutrition-hidden`, shown only when count > 0.

- [ ] **Step 1: Write failing tests:**
  - `kcalLabel` with calculated `[540, 540]` → `"540 kcal · calculated"`; estimated `[480.4, 589.6]` → `"480–590 kcal · estimated"`; insufficient → `"not enough data"`; dish basis uses `dish.kcal`.
  - `spanText([12.2, 12.4], 'g') === '12 g'`; `spanText([10, 14], 'g') === '10–14 g'`.
  - `servingsText` estimated `[3.4, 5.2]` → `"≈3–5 servings (estimated)"`.
  - `rangesLive(null) === false`.
- [ ] **Step 2: Run** `cd frontend && npm test` → FAIL.
- [ ] **Step 3: Implement** helpers and components.
- [ ] **Step 4: Run** the frontend gate → PASS.
- [ ] **Step 5: Commit** `feat(nutrition): show calculated and estimated ranges`.

### Task 9: Homepage tickets

**Files:**
- Modify: `frontend/src/landing/data.ts`, `docs/design/landing-2026-11-30/site/app.js`, `docs/design/landing-2026-11-30/port/make_engine.py` only if a `sub()` pattern stops matching
- Regenerate: `frontend/src/landing/engine.js`
- Test: `frontend/tests/nutritionRanges.test.ts` (extend), `docs/design/landing-2026-11-30/port/check-home.cjs`

**Interfaces:**
- Consumes: Task 8 `kcalLabel`, `rangesLive`.
- Produces: `LandingRecipe.kcalText: string | null` — when live, `kcalLabel(n)` with " a serving" after "kcal" for calculated/estimated (`"540 kcal a serving · calculated"`); when not live, `null`. `app.js` ticket footer and detail panel print `r.kcalText` when set, else today's strings.

- [ ] **Step 1: Write failing test**: a `toRecipe`-level helper `landingKcalText(n)` exported from `data.ts` returns `null` when not live and `"480–590 kcal a serving · estimated"` for the estimated fixture.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**; regenerate engine (`uv run --no-project python docs/design/landing-2026-11-30/port/make_engine.py docs/design/landing-2026-11-30/site frontend/src/landing/engine.js`).
- [ ] **Step 4: Run** frontend gate, then with backend and `vite preview` running: `node docs/design/landing-2026-11-30/port/check-home.cjs http://127.0.0.1:4173` and `check-home-edges.cjs` → PASS (flag off: no visible change).
- [ ] **Step 5: Commit** `feat(home): ticket kcal follows nutrition ranges`.

### Task 10: Run on the real data and report

**Files:**
- Modify: none (data only); write report to `docs/superpowers/plans/2026-12-05-recipe-nutrition-report.md`

- [ ] **Step 1:** `cd backend && DJANGO_SECRET_KEY=dev uv run --no-sync python manage.py migrate && ... link_ingredients && ... recompute_nutrition` → no errors; record status counts.
- [ ] **Step 2:** `... validate_nutrition --ranges` and `... nutrition_launch_check` → record the three gate numbers (expected to fail coverage before any review).
- [ ] **Step 3:** With `NUTRITION_RANGES_LIVE=1` on the dev server only, screenshot a calculated, an estimated and an insufficient recipe page plus the homepage hero via the Playwright check scripts; confirm copy matches Global Constraints. Turn the flag back off.
- [ ] **Step 4:** Write the report: status counts, gate numbers, top 20 queue entries by kcal impact, screenshots' paths, and how to review (`/admin/recipes/ingredientlink/`).
- [ ] **Step 5: Commit** `docs(nutrition): first run of ranges on the full database`.
