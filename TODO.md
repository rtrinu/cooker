# To do

Work for the `small-fixes` branch, in priority order: user impact against
effort. Size is a rough guess. S is under an hour, M is a few hours, L is a
day or more.

## Priority queue

| # | Item | Impact | Size |
|---|------|--------|------|
| 1 | ~~Whole-recipe calories when there is no serving count~~ (done) | Nutrition on 23,837 recipes instead of 228 | M |
| 2 | ~~Homepage resize and clock errors~~ (done) | Two console errors; the rail doesn't redraw after a resize | S |
| 3 | ~~Remove the Data and API pages, API references and transparency copy~~ (done) | Simpler site | S |
| 4 | ~~Finder screen jolt when picking ingredients~~ (done) | Every Finder user | S–M |
| 5 | Raise nutrition coverage by fixing ingredient matching and quantities | 19,081 recipes show only a lower bound ("≥") | M–L |
| 6 | Finder filters: calories, protein, diet, cuisine | Finder feature | M |
| 7 | Janky rail dragging with the mouse | Homepage feel | M |
| 8 | Smaller issues found along the way (see below) | Low | S each |

Notes on the order:
- **#1 before #6.** Most recipes have no per-serving figure, so a calories or
  protein filter in the Finder would hide almost everything until #1 and #5
  are done.
- **#5 is now the most valuable item.** After #1 almost every recipe has a
  figure, but most of them are lower bounds.

## 1. Nutrition: whole-recipe calories (done)

Recipes with no serving count (24,812, since the Kaggle file has none) now get
a panel for the whole recipe, labelled that way on cards, list rows, recipe
pages and the homepage. No portion size is guessed. After `recompute_nutrition`:

- **23,837 of 25,044** recipes have nutrition, up from 228. 23,609 of them
  are whole-recipe totals.
- **693** have every ingredient line measured. **4,756** have at least 75%.
  The rest are lower bounds, shown with "≥" (now on the homepage too).
- **Filters.** The calorie and protein filters already treat whole-recipe
  panels apart ("No serving count: whole-recipe values"). They aren't judged
  as one serving.

## 2. Homepage errors (done)

- [x] **Resize error.** The resize handler called `renderTally()`, which
  doesn't exist; it now calls `renderTallyReceipt()`.
- [x] **Clock error after leaving.** Couldn't reproduce. Leaving the homepage
  stops all its listeners. The error came from the dev server hot-reloading
  files during a branch switch while the old page was still open.

## 3. Remove (done)

- [x] **Pages.** The Data page, its route, and the Data and API links in the
  header, footer, recipe pages and homepage are gone.
- [x] **API docs and schema.** The API no longer serves `/api/docs` or
  `/api/openapi.json`. `frontend/openapi.json` stays as an internal build file
  (`manage.py dump_openapi`).
- [x] **Copy.** Removed the homepage's "Where the recipes come from" section,
  which was also out of date (it said all recipes were 30 from one USDA
  cookbook), and "every figure keeps its source". Kept "Only numbers someone
  measured", "shows the gap, not a guess" and "No invented numbers". The footer
  now says each recipe page credits its source and licence.

## 4. Finder screen jolt (done)

- [x] **Jolt.** Picking an ingredient added the "In your kitchen" list and then
  "More labels" above the ingredient browser, pushing it about 200 px down
  under the pointer. Both lists now sit below the browser, and picking moves it
  0 px.

## 5. Nutrition coverage

Measured on 225,904 ingredient lines:
- **Recipes by share of lines that convert:** 2,398 under 25%; 6,378 at
  25–50%; 11,511 at 50–75%; 4,757 at 75% or more.
- **32,052 lines** have grams but their ingredient has no USDA nutrition.
- **10,429 lines** have USDA nutrition but their quantity didn't convert to
  grams.

To do:
- [ ] **Unmatched ingredients.** Match the most common ones to USDA foods:
  - Ground cinnamon (2,499 lines);
  - cooking spray (1,067);
  - cream cheese (1,041);
  - Worcestershire sauce (797);
  - packed brown sugar (691);
  - Ground ginger (630);
  - confectioners' sugar (613);
  - green and red bell pepper (998);
  - extra-virgin olive oil (447);
  - Dried basil (441).
- [ ] **Salt and pepper.** Treat "salt and pepper" style lines (about 3,500
  lines across their spellings) as negligible, so they don't count against
  coverage.
- [ ] **Garbled fractions.** Fix quantities like "V cup" and "M cup". These look
  like fractions garbled in the Kaggle file, so they don't convert.
- [ ] **Butter.** "Unsalted butter, soft" doesn't measure (seen on Black Magic
  Chocolate Chip Cookies, which shows ≥ 8 g fat).
- [ ] **Missing alias targets.** `load_aliases` reports two missing targets,
  "Raisins" and "Cheese, parmesan".

## 6. Finder filters

- [ ] **Filters.** Add the Recipes page's filters to the Finder:
  - calories and protein;
  - dietary (vegetarian, vegan, dairy-free, gluten-free, nut-free);
  - cuisine.

  `find_recipes` already ranks whatever queryset it's given, so the backend
  can reuse the Recipes list filters. Most of the work is the Finder's UI.
- [ ] **Cuisine data.** Check how many Kaggle recipes have a cuisine before
  building that filter. The file has a `cuisine_list` column.

## 7. Rail dragging

- [ ] **Dragging.** Dragging the rail with the mouse is janky. Not measured
  yet.

## 8. Smaller issues found along the way

- [ ] **USDA names.** Recipe ingredient lists show USDA food names such as
  "Sugars, granulated" and "Egg, whole, raw, fresh" instead of the recipe's
  own wording.
- [ ] **Label names.** Homepage label suggestions use USDA names, so typing
  "cumi", "cilan" or "mozz" suggests nothing, and some labels read "spices".
  This was set aside earlier.
- [ ] **Homepage browser check.** `check-home.cjs` needs Playwright, which
  isn't installed locally.
- [ ] **Homepage sheet.** The homepage recipe sheet doesn't show the "ingredient
  list looks incomplete" warning. This was set aside earlier.
- [ ] **Node version.** The frontend needs Node 20.19+ or 22.12+, but nothing
  says so. Add `engines` to `package.json` and a `.nvmrc`.
- [ ] **README.** Document setup from scratch: migrate, the USDA and Kaggle
  imports, `recompute_nutrition`, then `compute_diet`. Also note that
  `make_engine.py` needs `PYTHONUTF8=1` on Windows. The data isn't in the
  repo.
- [ ] **First search.** The first Finder search after the backend starts takes
  about 1.5 s while it builds its cache. Each backend process holds its own
  copy, which may matter if it's deployed with several workers.
