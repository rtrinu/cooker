# Recipe nutrition people can rely on — design

Date: 2026-12-05 · Branch: `nutrition`

## Intent

Every recipe should carry nutrition people can plan meals with — a calorie
budget, a protein target, the kcal/protein filters on the Recipes page. Where
the ingredient data supports an exact figure, show it as **calculated**; where
it can't, show an **estimated range** whose width is honest about what isn't
known. A wrong number is worse than no number: reliability beats coverage.

## Where things stand (cloud DB, 472 recipes)

- Pipeline today (`backend/recipes/nutrition.py`): each line → parse amount →
  grams (`units.resolve_grams`: explicit mass, USDA measure, else
  `standard_weights`) → scale the ingredient's best `IngredientNutrition` row.
  Lines that fail add nothing; a partial panel is published as a lower bound.
- 284 recipes have a `Nutrition` row; 10 are complete, 153 cover under half
  their lines. 188 have none.
- Recipe lines point at card-named `Ingredient` rows ("Cheddar Cheese"); USDA
  nutrition sits on USDA-named rows ("Cheese, cheddar"). Only 183 of the 1,638
  ingredients recipes use carry nutrition; 1,455 names are unlinked
  (`nutrition_gaps`). Links are made by `data/aliases.json` +
  `rematch_ingredients`, which repoints lines at the USDA row.
- 1,794 of 3,884 lines have no grams.
- The current fuzzy matcher makes wrong links ("Chicken" → "Chicken,
  meatless", "Pizza dough" → "Phyllo dough", "Whole-wheat tortillas" →
  "Crackers, whole-wheat").
- 161 recipes have no serving count. `Recipe.category` is "modern" for all
  472, so it can't drive portion sizes.
- 30 recipes keep their source's printed panel (`NutritionReference`);
  `validate_nutrition` scores computed panels against them.

## Goals

1. Every line contributes either a calculated value or an estimated low–high
   range, or is explicitly "negligible" (salt, water, spices to taste) — never
   silently nothing.
2. Recipe panels become ranges: `low`/`high` per nutrient. Equal when nothing
   is estimated.
3. A review queue in Django admin where the owner confirms or fixes
   ingredient → USDA links, highest-calorie names first.
4. Per-serving figures for recipes without a serving count, via an estimated
   serving count shown as such.
5. Filters that never admit a recipe that could break the limit.
6. Accuracy proven against the 30 printed panels.

## Non-goals

- New recipe sources, micronutrients (sodium, sugar, vitamins), a public
  nutrition API, or user accounts.
- Editing recipe text or quantities by hand.
- Mobile layout work beyond not breaking existing pages.

## Anti-goals (fail even if it "works")

- A confident-looking number built on a wrong match or an invented weight.
- A filter result that includes a recipe whose range crosses the limit.
- Any served figure that can't be traced line by line to its source and rule.
- An estimate shown without the word "estimated" and its range.

## Decisions made with the owner

- **Review by a person (B):** automatic matcher proposes, owner approves or
  fixes in a queue; unreviewed links count only as wide estimates.
- **Ranges (B):** cards show `480–590 kcal · estimated`; all-calculated
  recipes show `490–600 kcal · calculated`. If `high > 1.5 × low` for kcal, the
  card shows no number ("not enough data") rather than a misleading one.
  (Raised from 1.3× on 2026-12-09, with the ±10% data floor below.)
- **Data floor (2026-12-09):** every line spans at least ±10% around its
  midpoint, because USDA values are averages and a printed panel's brand or
  batch differs by about that much. A measured, reviewed line is still
  `calculated`; it is no longer a single number.
- **Drained canned food (2026-12-09):** a line that says "drained" of a
  with-liquid canned row counts 70% of that weight (±15%) at USDA's drained
  row's values, when USDA has one.
- **Filters:** a maximum is tested against `high`, a minimum against `low`.
- **No serving count (C):** show the whole-dish range, plus an estimated
  per-serving range beside it, labelled `≈4 servings (estimated)`.
- **Approach 1:** extend the existing pipeline (below).
- **Launch gate (B):** build everything, but the public display switches to
  the new ranges only when reviewed links cover ≥ 80 % of estimated calories
  **and** the accuracy check passes (section 8). Until then the current
  display stays. The switch is a setting (`NUTRITION_RANGES_LIVE`, off by
  default), not a code change; the review queue and recomputation work with
  it off.

## Calls made by the designer (owner to check)

- **Existing `aliases.json` links start as `auto`, not `reviewed`.** Some are
  wrong ("Dijon mustard" → yellow mustard, "Egg, beaten" → frozen egg), and a
  bad link shown as "calculated" is the first anti-goal. The queue lists
  these first under "confirm existing links" so they're quick to approve.
- **Links are keyed by card name.** Card rows were deleted by
  `rematch_ingredients`; card names survive as `Ingredient.aliases` and in
  `RecipeIngredient.raw_text`. A new `IngredientLink` (normalised card name →
  USDA `Ingredient`, status, score, reviewer, date) holds links; recipe lines
  keep pointing at USDA rows as now. A data migration seeds links from
  existing aliases.
- **Builder change (planning):** links are keyed by the `Ingredient` row the
  lines point at, not by card-name text: unlinked card rows still exist, and
  alias-linked lines already sit on USDA rows (their link starts `auto` to
  itself). Reviews export to `data/reviewed_links.json`, not `aliases.json`,
  because `rematch_ingredients` deletes rows named in `aliases.json`.
- **The database is the source of truth for reviews.** Review runs in the
  owner's admin (local or server). An `export_links` command writes reviewed
  links to `data/aliases.json` for committing; import/rematch read it, so
  reviews survive re-imports and reach other databases.
- **The 1.5× check applies to the whole-dish range** (ingredient
  uncertainty only). Serving-count uncertainty is shown, not gated, so
  recipes without a count aren't all "insufficient".
- **Filters use the per-serving range, including serving uncertainty.** An
  estimated-servings recipe passes "under 600 kcal" only if its per-serving
  `high` is under 600 — consistent with "never admit a recipe that could
  break the limit".
- **`servings = 1` is suspect when the dish weighs over 700 g.** Such
  recipes take the estimated-servings path too (23 recipes have
  `servings = 1`; `Recipe.servings` defaults to 1).
- **Accuracy gate fails → tune, don't ship.** If fewer than 80 % of printed
  kcal fall inside our ranges, adjust matcher/rule margins and re-run; the
  launch switch stays off.

## Approaches considered

1. **Extend the existing pipeline — chosen.** Line-level ranges, better
   matcher, admin review queue, serving estimates, validation. Reuses what
   exists, every figure is auditable, no new services. Most work.
2. **External nutrition API** (Edamam, Nutritionix). Fast to start, but paid
   keys and network egress, licences that may clash with the Data & licences
   page, and matching the owner can't see or correct. Rejected: undermines
   "people can rely on it".
3. **Recipe-level estimate from similar recipes.** Cheap, but not tied to the
   ingredients. Rejected: fails the reliability goal.

## Design

### 1. Line ranges

Each line resolves to a `low`/`high` gram amount and a link state, giving a
nutrient range = grams range × the linked food's per-100 g values (or a
range of foods' values, see unreviewed links).

| Line situation | Grams | Food values | Result |
|---|---|---|---|
| Explicit mass or USDA measure, reviewed link | exact | exact | calculated |
| Standard weight (`standard_weights`) | ± rule margin | exact | estimated |
| Named rule (frying oil, "oil for greasing", "to taste") | rule's range | exact | estimated |
| Unreviewed automatic link | as above | widened by the link's uncertainty | estimated |
| Negligible (salt, water, pepper, spices, baking soda, "to taste" garnish) | — | 0–small cap | negligible |
| No link, no rule | — | — | **blocks the panel** |

- Rules and their margins live in one data module next to
  `standard_weights.py` (e.g. frying oil absorbed: 10–20 % of the oil listed,
  capped; "oil for greasing": 0–1 tbsp). Each rule has a name shown in "how
  this was worked out".
- A line with no amount ("butter for the pan") uses a named rule if one
  matches, else blocks the panel.
- A blocked line means the recipe shows no figure — no more lower bounds.

- No amount (2026-12-09, owner approved): fresh herbs and spice mixes
  listed without an amount ("Chives", "Herbes de Provence"), and grated
  zest or peel (not candied peel), count as
  negligible. Cooking fat listed without an amount ("Olive oil", "butter")
  is assumed to be 1-3 tbsp (14-42 g), shown as the rule "assumed 1-3 tbsp".
  Nut butters stay blocked. Flavourings with no amount (lemon or lime
  juice, vinegar, hot, fish or soy sauce, mustard, capers, tea) are assumed
  0-45 g, "assumed flavouring (up to 3 tbsp)"; sweet and seed toppings
  (powdered, icing, vanilla or cinnamon sugar, sprinkles, sesame seeds) are
  assumed 0-15 g, "assumed topping (up to 1 tbsp)". Vegetables, stock and
  dense sauces are not: their amount matters. Other missing amounts are entered by the owner
  on the amounts page and kept in `data/entered_amounts.json`.

### 2. Matcher and link state

- Store the link in `IngredientLink` (see calls above): card name, target
  USDA ingredient, `status` (`auto` | `reviewed` | `rejected` |
  `negligible`), `score`, reviewer, date. Reviewed links are exported to
  `data/aliases.json` by `export_links`.
- Improved automatic matcher: rank USDA candidates by head-noun agreement,
  token overlap and form words ("ground", "dried", "canned"), penalising
  known traps ("meatless", "babyfood", "dried" vs fresh, "flour" vs whole
  grain). Its top candidate is an `auto` link; the score sets how much the
  unreviewed range widens.
- `auto` links widen the line's nutrient range by mixing the top candidates'
  per-100 g values (min/max across candidates within a score window), so an
  ambiguous match shows up as a wider range rather than a wrong number.
- Bare everyday names (2026-12-09, designer's call): "egg", "sugar",
  "milk", "olive oil", "flour", "water", "lemon" mean the everyday USDA row
  (`links.DEFAULT_FOODS`: whole egg, granulated sugar, whole milk, olive oil,
  enriched all-purpose flour, tap water, lemon without peel). The scorer tied
  them with namesakes and picked yolk, brown sugar, sheep milk, carob flour,
  water spinach and lemon peel. A default link uses that one row, with no
  namesake alternatives. A qualified name ("brown sugar") still goes through
  the scorer. "Ground beef" is left out on purpose: its lean share is
  genuinely unknown, so its range stays wide.

### 3. Review queue (Django admin)

- One custom admin page: card-named ingredients ordered by calorie impact
  (sum of estimated kcal across all recipe lines using them), then by number
  of recipes.
- Each row: the card name, example lines from recipes, top 5 USDA candidates
  with kcal/protein per 100 g, and actions: **accept**, **pick another**
  (search USDA rows), **negligible**, **skip**.
- Saving recomputes the affected recipes' panels immediately.
- A progress line: "Reviewed 120 of 1,455 names, covering 82 % of estimated
  calories."

### 4. Recipe panel

`Nutrition` gains `low`/`high` per nutrient (kcal, protein, carbs, fat,
fibre), `status` (`calculated` | `estimated` | `insufficient`),
`servings_estimated` (bool) and the serving count used. Existing fields
(`lines_used`, `confidence`, `warnings`, `weight_g`) stay for audit.

- `calculated`: every line calculated or negligible; spans only the ±10%
  data floor.
- `estimated`: any estimated line; kcal `high ≤ 1.5 × low`.
- `insufficient`: a blocked line, or kcal spread over 1.5×. No figure served.

### 5. Servings when the recipe has none

- Estimate servings = total dish weight ÷ typical portion (e.g. 350 g for a
  main; builder sets one default plus overrides by keyword in the title —
  "bread", "cookies", "soup", "salad" — in a small data table).
- The serving estimate is itself a range (e.g. portion 280–420 g), so it
  widens the per-serving range; it never touches the whole-dish range.
- Served: whole-dish range always; per-serving range labelled
  `≈N servings (estimated)`.

### 6. Filters

Rewrite `nutrition_filters.py`: `max` limits test `high`, `min` limits test
`low`; `insufficient` recipes are excluded when any nutrition limit is set
(with a count shown, "N recipes hidden: not enough data"). Replaces the
lower-bound tiers and flags.

### 7. Display

- Cards (Recipes list, Finder cards, homepage tickets): `540 kcal ·
  calculated`, `480–590 kcal · estimated`, or `not enough data`.
- Recipe page `NutritionFacts`: ranges per nutrient, the serving basis, and
  "how this was worked out" listing each line as calculated / estimated
  (rule name) / negligible.
- Homepage landing data (`frontend/src/landing/data.ts`) reads the new
  fields; the engine's "kcal not measured" copy becomes the three states.

### 8. Accuracy check

Extend `validate_nutrition`: for each of the 30 printed panels, report
whether the printed kcal and protein fall inside our range, and our range
width. Target (lowered from 90 % by the owner on 2026-12-09): ≥ 80 % of printed kcal inside our range, median kcal range
width ≤ 35 % (raised from 25 % on 2026-12-09 with the ±10% data floor). Run before shipping and after review sessions.

Since 2026-12-10 the check also covers 49 USDA MyPlate Kitchen recipes
(`recipes/data/myplate-recipes.json`, 79 printed panels in all). They are
federal-authored pages only, so public domain and free for commercial use.
myplate.gov was retired in January 2026 and the Internet Archive refuses this
environment, so the text was taken from the scrape in the public repo
`knp4830/minced` (`supabase/seed-recipes-w14-myplate-rescue.sql`). Only USDA's
own text was kept: title, raw ingredient lines, steps, servings, printed
panel and source URL. Their parsed fields were not copied. The file sets
`"ingredient_lines": "plain"`, so `import_recipe_json` reads the lines with the
free-text parser instead of the Team Nutrition card splitter. Six pages had
no ingredient lines and were skipped.

Since 2026-12-11 it also covers 53 NHLBI Healthy Eating recipes
(`recipes/data/nhlbi-recipes.json`, 43 with a printed panel; 122 panels in
all). Every page names an NHLBI/NIH cookbook as its source, so all are federal
works. They were read straight from nhlbi.nih.gov. Their slugs are
`nhlbi-<page>` because three titles match MyPlate recipes; entries can now set
`slug` for that reason. "Oven-Fried Yucca" is the same recipe as MyPlate's and
was left out.

## Constraints

- Django + Django Ninja backend, SQLite in dev; migrations must apply to the
  existing DB without losing reviewed links.
- API shape changes must regenerate `frontend/src/api/schema.d.ts`
  (`dump_openapi`) and keep the frontend typecheck green.
- Homepage engine is generated (`make_engine.py`); change its sources, not
  `engine.js`.
- Existing checks stay green: backend tests, frontend lint/typecheck/tests/
  build, `check-home.cjs`, `check-home-edges.cjs`.

## Left to the builder

- Exact rule margins, negligible list and portion table (documented in code,
  owner can read them in the "how this was worked out" view).
- Model shape for links (fields on `Ingredient` vs `IngredientLink`).
- Matcher scoring details and the candidate-mixing window.
- Admin page layout within Django admin conventions.
- Order of work, provided matcher + review queue land before the display
  changes, so the owner can start reviewing early.
