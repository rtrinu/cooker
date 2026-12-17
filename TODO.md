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
| 5 | ~~Raise nutrition coverage by fixing ingredient matching and quantities~~ (first pass done) | Complete panels 693 → 2,867; at least 75% measured 4,756 → 12,200 | M–L |
| 6 | ~~Finder filters: calories, protein, diet (now including halal), cuisine~~ (done) | Finder feature | M |
| 6b | ~~Skeleton loading wherever something takes long to load~~ (done) | Homepage rail and labels, recipe page, ingredient browser | S–M |
| 7 | ~~Janky rail dragging with the mouse~~ (done) | Homepage feel | M |
| 11 | ~~Diet tags wrong when the ingredient list is missing lines (Gold Rush is "halal" but uses bourbon)~~ (done) | Trust in the diet filters | M |
| 10 | ~~Allergen warnings for the 14 major allergens, and links to allergen-free recipes~~ (done) | Safety for anyone with an allergy | M–L |
| 13 | ~~Landing page: example kitchen not interactive, and clearly labelled as an example~~ (done) | Less confusion on the homepage | S |
| 14 | ~~Make "Browse ingredients" more prominent~~ (done) | More people find the ingredient browser | S |
| 15 | ~~Estimated time to make each recipe~~ (done) | Helps people choose what to cook | M–L |
| 12 | ~~Landing page: no card flip in the "Only numbers someone measured" animation~~ (done) | Calmer homepage | S |
| 9 | Recipe ranking by users: likes that raise a recipe's popularity (waits for accounts) | Helps people pick a recipe others trust | L |
| 8 | Smaller issues found along the way (see below) | Low | S each |

Notes on the order:
- **Open items are listed by priority, not by number.** #11 first: a wrong
  diet tag can mislead someone who avoids alcohol or pork. #10 builds on the
  same ingredient checks, so it follows. #13, #14 and #12 are quick and ship
  together. #9 waits until the site has real users.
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

## 5. Nutrition coverage (first pass done)

Results after `rematch_ingredients`, `recompute_nutrition` and `compute_diet`:

| | Before | After |
|---|---|---|
| Unmatched ingredient lines | 90,484 | 57,747 |
| Recipes with nutrition | 23,837 | 24,243 |
| Every line measured | 693 | 2,867 |
| At least 75% measured | 4,756 | 12,200 |

What changed:
- [x] **Curated aliases.** Added 212 aliases to `data/aliases.json`, each checked
  against a USDA row with nutrition. They cover the most common and
  highest-calorie names, such as cream cheese, brown sugar, butter variants,
  chocolate chips, cinnamon, ginger, bell peppers, onions and herbs. They also
  cover the split egg lines ("2 egg" + "whites").
- [x] **Dangling "or".** "salt, or" and "olive oil, or" resolve to the food before
  the "or", in both the matcher and `rematch_ingredients`.
- [x] **Negligible lines.** Salt, pepper, water, ice and cooking spray lines that
  can't be measured (usually no amount) count as 0 kcal. They no longer leave
  the recipe a lower bound.
- [x] **Broken alias targets.** Fixed "raisins" and "Parmesan".

Still to do:
- [x] **Core names (big-fixes).** A name that misses is retried in shorter
  forms, looked up exactly and never fuzzy-matched: "apples - peeled, cored"
  → "apples", "container frozen whipped topping, thawed" → "whipped
  topping". The alias file now also overrides aliases an older fuzzy pass
  saved: fresh tomatoes had been counted as canned crushed, chicken tenders
  as breaded and smoked sausage as turkey. Together with the ambiguous names
  below and the fish names, unmatched lines fell from 57,747 to 44,776. At
  least 75% measured went from 12,200 to 14,859 recipes, and complete panels
  from about 2,900 to 4,169.
- [ ] **More aliases.** Round 1 (179 aliases for the most common names:
  broths, beans, pasta, shrimp, cuts of beef and pork, spirits, wines,
  spices) took unmatched lines from 44,776 to 35,131. At least 75% measured
  is now 16,785 recipes and complete panels 5,209. 14,730 names are left;
  `manage.py nutrition_gaps --report` ranks them. Left out on purpose: food
  colouring, xanthan gum, liquid smoke, and Alfredo sauce (USDA only has the
  dry mix).
  Round 2 (247 aliases: cooked and rotisserie chicken, bouillon cubes, cheeses,
  flours, rices and pastas, jams, sauces, liqueurs) plus three fixes:
  "2 fluid ounces rum" had lost its unit to the name ("fl oz rum", 815 lines,
  migration 0021); "butter at room temperature" now matches butter; cracked
  pepper, flaky and pickling salt count as 0. Unmatched lines 35,131 → 29,650,
  at least 75% measured 17,846 recipes, complete panels 6,099; 13,707 names
  left. Also left out: MSG, gochujang, curry paste, lemon curd, pizza dough,
  gnocchi, sourdough starter, fresh tarragon (only dried in USDA).
  Round 3 (282 aliases: salt-and-pepper pairs, liqueurs and vermouth, dry
  beans and lentils, pasta shapes, cuts of lamb, beef and pork, hot dogs,
  breadcrumbs, crackers, nuts, chocolate, salsas and spices) repointed 6,920
  lines. Unmatched lines 29,650 → 22,713, at least 75% measured 17,846 →
  18,461 recipes, complete panels 6,099 → 6,663; 12,924 names left. Also
  left out: pepperoncini, pickle juice, French-fried onions, dry ranch and
  Italian dressing mixes, crescent dough, ham hocks, prosciutto, adobo and
  five-spice, sprinkles and food colouring, and "sausage" or "crackers" with
  no kind given.
  Round 4 (300 aliases: salts, broths, dried beans and pasta shapes, cuts of
  beef, pork and chicken, cooked chicken and turkey, pie crusts and puff
  pastry, cake and pudding mixes, gelatin mixes, liqueurs, chiles, celery and
  garlic wordings, canned tomatoes and corn) repointed 2,852 lines. Unmatched
  lines 22,713 → 19,861, at least 75% measured 18,461 → 18,828 recipes,
  complete panels 6,663 → 7,072; 12,208 names left. The next 300 names cover
  only about 1,700 lines, so further gains need a general fix (brand names,
  package sizes) rather than more aliases. Also left out: Swerve (no
  erythritol row), light coconut milk, balsamic glaze, udon, halloumi, tater
  tots, peanut butter chips, apple butter, Tajin, harissa and curry pastes.
- [ ] **Frying oil (decided: leave unmeasured).** "Oil for frying" lines stay
  unmeasured on purpose. Counting the whole quart would be wrong, because most
  of it stays in the pan.
- [x] **Garbled fractions.** The home cards' broken font numbers its
  fractions in Unicode order from K: K ½, L ⅓, M ⅔, N ¼, O ¾ ... V ⅛, W ⅜,
  X ⅝. L, V and W were read off the rendered Aztec Grain Salad card (all 17
  lines match), and M and X follow from the order. The importer decodes them
  all, in directions too. Migration 0020 fixed the 33 stored lines and 4
  direction steps.
- [x] **Main ingredient weighed but not matched.** "<fish> fillets" drops the
  cut word ("salmon fillets" → "salmon"; "filet mignon" is left whole), and
  20 common fish have aliases. Honey mustard salmon went from 29 kcal and
  0 g protein to 972 kcal and 93 g.
- [x] **Ambiguous names.** Matched to the lower-calorie reading, so a panel
  stays a lower bound: almond, soy and oat milk unsweetened, applesauce
  unsweetened, whipped cream as the pressurised topping, whipped topping as
  Cool Whip. Rice vinegar, Italian seasoning, garam masala and almond
  extract use the nearest plain row (distilled vinegar, dried oregano,
  coriander seed, vanilla extract), a few kcal off at spoon amounts.
  Cinnamon sticks and bay leaves count as 0, since they come out again.
- [x] **Frying oil note.** Recipes that fry (471) say under their nutrition
  that frying oil isn't counted and how to measure it.

## Halal tag (done)

- [x] **Tag.** A "Halal" tag and Recipes filter, halal-friendly: no pork, lard,
  alcohol or gelatin (or marshmallows, Jell-O, blood). Vinegars, extracts and
  halal gelatin don't block it. A tagged recipe with meat says to buy
  halal-certified meat. 18,931 recipes are tagged, 5,942 of them with meat.
- [x] **Fish note.** A new Pescatarian tag (no meat other than fish and
  seafood; 15,358 recipes, 1,177 with fish) splits the meat rules. The halal
  note now shows only when a recipe has meat other than fish, so 1,046
  fish-only halal recipes lose it. "Oyster crackers" no longer count as
  seafood (7 recipes became vegetarian).
- [x] **Rennet (decided: a note, not a block).** Halal-tagged recipes with a
  cheese that may be set with rennet (parmesan, mozzarella, cheddar and so
  on) say to choose cheese labelled halal or made with microbial or
  vegetable rennet. Cream cheese, ricotta, paneer, mascarpone, cottage
  cheese and vegan cheese don't trigger it.

## 6. Finder filters (done)

- [x] **Filters.** The Finder has a Filters panel with diet (including halal),
  cuisine, calories and protein. A new pantry search keeps the filters.
- [x] **Calories and protein are whole-recipe totals.** Only 232 of 25,044
  recipes say how many they serve, so a per-serving limit could judge almost
  none of them. Scales run 0–5,000 kcal and 0–200 g, and the top of each
  means no limit. Partly measured recipes stay while they could still pass.
  Recipes with no nutrition are left out once a range is narrowed.
- [x] **Cuisine from category names.** The Kaggle file's `cuisine_list` is
  noise: most recipes get four or more cuisines, BBQ ribs are "Korean", and
  only 5 are Mexican. Cuisine now comes from category names ("Mexican Main
  Dishes"), skipping dish names like "French Toast" and "Dutch Oven". That
  gives 3,187 recipes a cuisine (13%). `manage.py assign_cuisines` backfills
  it.
- [x] **Whole recipe or per 100 g.** The Finder and the Recipes page share
  one nutrition control: a "Whole recipe / Per 100 g" switch and the two
  sliders. Per 100 g divides the whole dish by the weight of its measured
  lines, so it's judged as it stands. A partly measured recipe isn't a bound
  on it either way. The per-serving filter is gone from the UI; the API
  still accepts `basis=serving`.
- [x] **Cards on the per-100 g basis.** Finder cards and Recipes rows show
  figures on the page's basis: whole-recipe totals or per 100 g. A partly
  measured panel is marked "≥" in all and "~" per 100 g, where it's only an
  estimate.
- [x] **More cuisine coverage.** A recipe with no cuisine gets one from its
  title: a cuisine word ("Mexican Lasagna") or a dish one cuisine owns
  (tacos, risotto, pad thai, biryani, pierogi). Words that travel (curry,
  dumplings, kebab, fried rice) are left out, as are Swiss cheese, Danish
  pastry and Pennsylvania Dutch. Recipes with a cuisine: 3,187 → 6,963.

## 7. Rail dragging (done)

- [x] **Throw speed.** The throw speed came from the gap between two pointer
  events, which can be 1 ms. A 350 px flick coasted another 1,860 px, and a
  drag held still before release still threw. The speed now comes from the
  last 100 ms of movement, capped at 3,000 px/s. A paused release doesn't
  coast; the same flick coasts 884 px.
- [x] **Grab during coast.** Grabbing the rail while it coasts now stops the
  coast, instead of the two fighting.
- [x] **Selection and link drag.** A drag no longer starts a text selection or
  drags a link off the page.

## 8. Smaller issues found along the way

- [x] **USDA names.** Recipe pages, the homepage sheet and Finder to-buy
  lists now use the recipe's own wording ("white sugar", "eggs, beaten").
  This is the API's new `display_name`. The matched USDA food still drives
  nutrition. A to-buy line uses the wording only when it still finds the same
  food, so ticking it off keeps working.
- [x] **Label names.** The homepage writer's vocabulary now takes every food
  part of a USDA name ("Spices, cumin seed" gives "cumin seed") and strips
  prep words. "cumi", "cilan", "mozz", "parm", "papr" and "oreg" now complete.
  The sheet reads the recipe's wording, so labels no longer read "spices".
- [x] **Homepage browser checks.** Playwright's Chromium is installed.
  `npm run check:home` and `npm run check:home-edges` run against the dev
  server (both pass), and the scripts find Playwright in `frontend/`. The edge
  check paged through every Finder result, which takes minutes on the full
  archive. It now asks the Finder to rank only the recipes shown.
- [x] **Homepage sheet.** The homepage sheet now shows the "ingredient list
  looks incomplete" warning under the ingredients, worded as on the recipe
  page.
- [x] **Node version.** `engines` in `package.json` and `frontend/.nvmrc` (22).
- [x] **README.** A top-level `README.md` covers setup from scratch, the
  rework commands, checks and the Windows notes.
- [x] **Compound foods in the Finder.** "butter" ticked "peanut butter
  cups" (2 Ingredient Reeses Brownies), and "peanut butter" ticked plain
  butter. A word that makes another food (peanut, almond or apple butter;
  coconut or oat milk; ice cream, cream of tartar, cream cheese) now keeps
  the two apart, in the Finder and on the recipe page.
- [x] **First search.** The server builds the Finder catalogue in a background
  thread as it starts (`warm_catalogue`, called from `wsgi.py` and
  `asgi.py`). The first search after a restart dropped from about 1.1–1.5 s
  to 0.2 s. Each worker process still holds and warms its own copy.

## 9. Recipe ranking by users

Users can like a recipe. Likes raise its popularity, so recipes other people
have cooked and liked are easier to find and more likely to be trusted.

- [x] **Decided: likes need an account.** Likes come with account creation,
  which is planned separately; nothing here starts until accounts exist.
- [ ] A like button on the recipe page and on Finder and recipe-list cards,
  with the count shown.
- [ ] Store likes (a `RecipeLike` model, unique per user and recipe) and keep
  a cached count on `Recipe`.
- [ ] Use popularity in ranking: a "Most liked" sort on the Recipes page, and
  a tie-break in the Finder after "fewest to buy", so popularity never beats
  what the user can actually cook.
- [ ] Guard against abuse: rate limits, and no likes from the same user twice.

## 10. Allergen warnings (done)

The 14 major allergens in UK and EU law: celery, cereals containing gluten,
crustaceans, eggs, fish, lupin, milk, molluscs, mustard, peanuts, sesame,
soya, sulphites and tree nuts.

- [x] `recipes/allergens.py` detects each one from the ingredient lines and
  the foods only the method names, reusing the diet rules' look-alike
  handling ("coconut milk" is not milk, peanuts are not tree nuts, soybean
  oil is exempt, "dashi kombu" is kelp). Stored on `Recipe.allergen_codes`
  by `compute_diet` and the importers. Counts: milk 15,359, gluten 14,981,
  eggs 9,099, tree nuts 3,069, sulphites 2,406, soya 1,609, fish 1,583,
  celery 1,560, mustard 1,297, sesame 758, crustaceans 723, peanuts 689,
  molluscs 271, lupin 0.
- [x] An "Allergens" panel on the recipe page: "Contains" stamps, or "none
  of the 14 found" (with a warning when the list looks incomplete), and a
  note to check labels.
- [x] "Contains ..." on Finder cards.
- [x] Links to allergen-free alternatives: each allergen on the recipe page
  links to recipes in the same category without it.
- [x] A "Free from" filter in the Finder and on the Recipes page (API:
  `free_from`). It also leaves out recipes whose list looks incomplete.
- [ ] Maybe: a marker on Recipes-page list lines (kept off for now; the
  lines show only the name, category and calories).

## 11. Diet tags on recipes with missing ingredient lines (done)

Gold Rush was tagged halal but is a bourbon cocktail. Its imported ingredient
list has only honey and water: the bourbon and lemon lines were lost on
import.

- [x] The method check (`completeness.py`) now looks for spirits (bourbon,
  whiskey, rum, vodka, gin, tequila, brandy, liqueurs, bitters...) and beer,
  as it already did for wine. A spirit only the method pours now blocks
  halal and shows "contains alcohol". 2,225 → 2,290 recipes contain alcohol.
  Look-alikes are skipped: Scotch eggs, Scotch bonnet, bourbon vanilla, rum
  extract, root and ginger beer, dough that looks like "foamy beer", and a
  cook drinking a beer while grilling.
- [x] Pork sausages (Italian, breakfast, bratwurst, kielbasa, andouille,
  mortadella) now count as pork unless the line names another meat
  ("turkey Italian sausage", "beef kielbasa"). 2,803 → 3,065 recipes
  contain pork; halal 18,931 → 18,668.
- [x] Recipes with too many gaps already get no diet tags at all
  (`ingredients_incomplete`).
## 12. "Only numbers someone measured" animation (done)

- [x] Keep the animation of the nutrition section on the landing page, but
  drop the card turning over. The numbers can change in place.

## 13. Example kitchen on the landing page (done)

- [x] Make the example kitchen read-only: no removing labels, no adding, no
  ticking boxes on the tickets.
- [x] Label it clearly as an example ("Example kitchen"), with the button
  to the Finder as the way to use your own ingredients.

## 14. Browse ingredients (done)

- [x] Make "Browse ingredients" more prominent in the Finder (and next to
  the ingredient input elsewhere), e.g. a proper button beside the input
  rather than a small link, so people know they can pick from a list.

## 15. Time to make (done)

None of the imported recipes carry times (the Kaggle file's prep and cook
columns are the dataset's own rough guesses, e.g. 74 minutes' cooking for
air-fryer potato slices whose method says 3 to 5), so `recipes/timing.py`
estimates them from each method.

- [x] Adds up every stated duration (longer end of a range, "per side"
  twice, "overnight" as 8 hours), plus hands-on time: 5 minutes to start, 1
  per ingredient, 3 per untimed step, 5 more for steps that knead, roll out,
  fill each, repeat or work in batches. Intervals ("every 5 minutes") and
  storage notes don't count. A time in the title ("10-Minute Mug Cake")
  caps it. Waiting (chilling, rising, marinating) is reported separately.
  Median 60 minutes; 5,354 recipes take 30 minutes or less.
- [x] Shown as "About 45 min" on recipe pages (with "including 4 hr
  waiting"), Finder cards and Recipes-page lines.
- [x] A "Ready in" filter (15 min to 2 hr) in the Finder and on the
  Recipes page (API: `max_mins`).
