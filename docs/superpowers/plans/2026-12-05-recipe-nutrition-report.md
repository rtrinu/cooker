# Recipe nutrition ranges — first run on the full database

Date: 2026-12-05 · Branch: `nutrition` · Flag: `NUTRITION_RANGES_LIVE` off

## What ran

```
manage.py migrate
manage.py link_ingredients        # 66 s; 0 reviewed links imported, 1,638 auto links
manage.py recompute_nutrition     # updated=284 ranges=472
manage.py validate_nutrition --ranges
manage.py nutrition_launch_check
```

## Results

Recipes (`NutritionRange.status`): **insufficient 419**, estimated 53, calculated 0.
Calculated is 0 by design until links are reviewed: unreviewed links are estimates.

Recipe lines (`RecipeIngredient.range_state`): estimated 1,951, blocked 1,140,
negligible 793.

Blocked lines by reason: **no amount 697**, **no weight 352**, no match 91.

Launch gate:

```
coverage 0% < 80%: FAIL
inside 0% < 90%: FAIL
median width 19% <= 25%: pass
reviewed 0 of 1638 names; 0 of 30 printed panels inside our range
```

29 of the 30 printed-panel recipes were `insufficient`. The one estimated,
Sweet Potato and Black Bean Stew (286–347 kcal against a printed 222), missed
because "Vegetable oil small pepper …" matched "Vegetable oil, palm kernel".

## Top 20 of the review queue (by estimated kcal impact)

| Ingredient row | Auto match | Score | kcal impact |
|---|---|---|---|
| Wheat flour, white, all-purpose, enriched, bl… | same | 1.00 | 76,417 |
| Butter, salted | same | 1.00 | 46,606 |
| Sugars, granulated | same | 1.00 | 40,386 |
| Oil, olive, salad or cooking | same | 1.00 | 22,891 |
| Egg, whole, raw, fresh | same | 1.00 | 20,154 |
| Milk, whole, 3.25% milkfat… | same | 1.00 | 17,762 |
| Cream, fluid, heavy whipping | same | 1.00 | 16,838 |
| Pasta, dry, enriched | same | 1.00 | 16,153 |
| Beef, ground, 80% lean meat / 20% fat, raw | same | 1.00 | 15,979 |
| Butter, without salt | same | 1.00 | 15,744 |
| whole chickens, wingtips removed | Fat, chicken | 0.20 | 8,165 — **wrong, reject/repick** |
| Potatoes, boiled, cooked in skin… | same | 1.00 | 8,143 |
| sunflower oil for frying | Oil, sunflower, linoleic | 0.50 | 8,130 |
| oil (to fry) | Oil, oat | 0.37 | 8,130 — **wrong, repick** |
| Rice, white, long-grain, regular, raw… | same | 1.00 | 7,665 |
| Onions, raw | same | 1.00 | 7,487 |
| Honey | same | 1.00 | 6,359 |
| Wheat flours, bread, unenriched | same | 1.00 | 6,325 |
| Kidney Beans | Beans, kidney, red, mature seeds, raw | 0.40 | 5,732 |
| Chicken, broilers or fryers, breast, skinless… | same | 1.00 | 5,370 |

Most of the top rows are lines already on USDA rows (linked to themselves):
"Confirm existing" in the admin filter accepts them in bulk.

## How to review

1. Run the backend and sign in to Django admin.
2. Open `/admin/recipes/ingredientlink/`. Rows are sorted by kcal impact; the
   header shows "Reviewed X of Y names, covering N% of estimated calories."
3. Tick rows whose top candidate is right and run **Accept top candidate**;
   use **Mark negligible** / **Mark rejected**, or open a row to pick another
   target. Each save recomputes the recipes that use it.
4. `manage.py export_links` writes reviews to `data/reviewed_links.json` for
   committing; `link_ingredients` reimports them on other databases.
5. Re-run `manage.py nutrition_launch_check`. When it passes, set
   `NUTRITION_RANGES_LIVE=1`.

## Blockers link review alone will not fix

Reviewing every link removes at most the 91 "no match" lines and narrows
estimates. The 1,049 "no amount" and "no weight" lines still block their
recipes, and 419 recipes have at least one blocked line. These need owner
decisions before the gate can pass:

- **No amount (697).** Lines with no quantity ("butter", "capers") and lines
  whose fraction was lost in PDF extraction ("V cup", "L cup", "M cup" — a
  glyph for ½, ¼, ¾). Options: fix the fraction glyphs at import; add named
  rules for common unquantified lines; or a line-level review.
- **No weight (352).** An amount the top candidate has no measure for
  (vegetables or garlic by cup/clove/piece; "1 can"; "400 gm" not parsed as
  grams). Options: fallback densities/piece weights per food group; try other
  candidates' measures; teach the parser "gm".

## Screenshots (flag on, local only, not committed)

- `.playwright-mcp/nutrition-estimated.png` — pdr-apple-pie: "510–546 kcal · estimated", 8 servings.
- `.playwright-mcp/nutrition-insufficient.png` — pdr-air-fryer-zucchini: "Not enough data".
- `.playwright-mcp/nutrition-home.png` — homepage tickets: all "not enough data".

`/recipes?kcal_max=600` showed: "Narrowing a range only includes recipes whose
whole range fits. 419 recipes hidden: not enough data." No page errors.

## After the final review fixes

The review found unsalted butter, potatoes "without salt", coconut milk "and
water" and similar foods counted as negligible seasonings, and weak automatic
matches ("dry brown lentils" → "Dry dessert wine") passing as narrow
estimates. After the fixes (negligible means the seasoning is the food's head
noun; auto matches under 0.3 block as "weak match" and widen by half their
shortfall from 1; "frozen"/"dried" trap words now apply):

- Recipes: insufficient 434, estimated 38, calculated 0.
- Lines: estimated 1,778, blocked 1,479, negligible 627.
- Blocked by reason: weak match 649, no amount 569, no weight 261.
- `pdr-puff-pastry` dish 5,728–5,738 kcal (was 2,473–2,488 without its butter);
  `pdr-apple-pie` dish 5,636–5,809 kcal (was 4,080–4,367).
- Gate: coverage 0 % FAIL, inside 0 % FAIL. Median width reads 0 % "pass" on
  no comparable recipes (deferred minor: the width check should need samples).

Review now unblocks more: accepting or repicking a weak match turns its lines
from blocked into measured.
