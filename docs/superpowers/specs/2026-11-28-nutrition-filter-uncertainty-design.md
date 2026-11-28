# Nutrition filters that respect uncertain panels

Date: 2026-11-28 · Size: small change

## Intent

People pick recipes by the ingredients they have; nutrition only changes what
they pick when they filter by calories or protein on the Recipes page. Today
those filters compare the stored per-serving number as if every panel were
exact. Of 547 recipes, 275 have no panel (silently hidden by any nutrition
filter) and 251 of the 272 panels are lower bounds, so a recipe that is really
175 kcal can pass "max 100 kcal", and real high-protein recipes fail "min 25 g".

Goal: when a filter is on, nothing that might match goes missing, nothing that
definitely fails shows, and anything uncertain is marked so the reader can judge.

## Goals

- Filters treat a lower-bound panel as a floor, not an exact value.
- Recipes with no panel stay visible under a filter, marked unknown.
- Filtered lists are ordered by panel completeness, alphabetical within each tier.

## Non-goals

- Improving the computed numbers (coverage, wrong matches, raw/cooked yield).
  That is the follow-up project; each fix there turns marks into plain results.
- Estimating the missing part of a lower bound (the later "option 3").
- Nutrition filters on the pantry finder page, or changing finder ranking.

## Anti-goals

- Hiding a recipe that might meet the filter.
- Showing a recipe that definitely fails it.
- Changing order or marks when no nutrition filter is set.

## Approaches

1. **Annotate in the queryset (chosen).** `list_recipes` annotates tier and
   per-filter flags with `Case`/`When`, filters, and orders by tier then name.
   Pagination stays correct and the logic lives in one place.
2. Sort and mark in Python after fetching. Rejected: pagination is 20 per
   page, so it would sort per page or force loading all recipes.
3. Store tier on `Nutrition`. Rejected: flags depend on the user's limit and
   can't be stored; the tier is already derivable from `lines_used`/`lines_total`.

The user chose option 2 of the filter behaviours ("show it, marked") over hiding
uncertain recipes or estimating the gap, and asked for an alphabetical list
prioritised by coverage.

## Design

**Tier** per recipe (always returned, used for ordering only when filtered):

- `full`: panel exists and `method == "source"` or `lines_used >= lines_total`.
- `lower_bound`: panel exists and `lines_used < lines_total` (the same
  condition that sets the `partial` warning in `nutrition.compute`).
- `unknown`: no panel.

**Filter rules** for each nutrient filter (`kcal`, `protein`), value `v`:

| Tier | `max` set | `min` set |
|---|---|---|
| full | keep if `v <= max` | keep if `v >= min` |
| lower_bound | drop if `v > max`; else keep, flag `<nutrient>-may-exceed` | keep; flag `<nutrient>-may-fall-short` if `v < min` |
| unknown | keep, flag `unknown` | keep, flag `unknown` |

Flags accumulate across filters (e.g. `kcal-may-exceed` and
`protein-may-fall-short`). Weak-estimate full panels get no flag; the panel's
existing "Weak estimate" label covers them.

**Ordering:** with any nutrition filter set, `order_by(tier_rank, name)` with
full, lower_bound, unknown. Without one, unchanged (`name`).

**API:** `RecipeListOut` gains `nutrition_tier: str` and
`nutrition_flags: list[str]` (empty when unfiltered). The OpenAPI schema and
`frontend/src/api/schema.d.ts` are regenerated.

**UI:** `RecipeListItem` already prefixes lower bounds with `≥`. It adds a
small badge per flag ("may exceed 400 kcal", "may fall short of 25 g protein",
"nutrition unknown"), worded in `lib/nutrition.ts` next to the existing warning
copy. No tier headings; the order carries the tiers.

**Tests:** API tests for each table cell, flag accumulation across both
nutrients, ordering by tier then name, unfiltered behaviour unchanged, and
pagination across a tier boundary.

## Left to the builder

- Exact badge wording and styling, consistent with the current warning chips.
- How flags are built in the query (annotations vs. a small post-step on the
  current page only — the filter and order must stay in the database).
