# Finder tabs: any vs most of my ingredients

Date: 2026-11-28 · Size: small change

## Intent

The pantry finder has one list, ranked first by how many pantry ingredients a
recipe uses, then by whether it has a nutrition panel, then by the share of
its ingredients the user has. That buries short, nearly complete recipes
(Zarangollo, 2 of 4) under long ones that happen to carry a panel (Tajine
Maadnous, 2 of 17). The user wants two ways to look at a pantry:

- **Any of my ingredients**: every recipe that uses at least one pantry
  ingredient, closest to complete first.
- **All of my ingredients**: only recipes that use every pantry ingredient
  entered. Buying the rest is fine. Same order.

## Goals

- Two tabs on the finder page, labelled exactly "Any of my ingredients" and
  "All of my ingredients", each showing its count.
- One ranking in both tabs: fewest ingredients still to buy, then highest
  share of the recipe's ingredients the user has, then name.
- The tab is part of the URL (`mode=all`; absent means any) so a search can be
  shared or reloaded.

## Non-goals

- Changing how a pantry term matches an ingredient (`terms_touch`).
- Treating salt, water and other staples as always on hand.
- Nutrition-based ranking of any kind; the nutrition tiebreak is removed.

## Anti-goals

- The All tab erroring or looking broken when no recipe uses every
  ingredient (with 10 pantry ingredients, none does today).
- Losing the user's page position semantics: switching tab starts at page 1.

## Approaches

1. **Mode parameter on the existing finder endpoint (chosen).** `find_recipes`
   computes hits once, ranks them, and returns both counts plus the page for
   the requested mode. One request gives both tab counts.
2. Two endpoints, one per tab. Rejected: duplicate parsing and matching, and
   the page needs both counts anyway.
3. Filter the All tab in the browser. Rejected: results are paginated on the
   server, so the browser never has the full list.

## Design

- "Still to buy" = `total_ingredients - matched_ingredients` (distinct
  ingredients), the same numbers the card shows as "have N of M".
- A recipe is in the All tab when it matched every pantry term
  (`len(matched) == number of pantry terms`). A pantry term no recipe uses
  therefore leaves the All tab empty.
- API: `GET /recipes/finder` gains `mode: "any" | "all"` (default `any`;
  anything else is a 422). `FinderOut` gains `any_count` and `all_count`;
  `count` stays and equals the count for the requested mode.
- UI: tabs above the result list on `FinderPage`. Switching sets `mode` and
  drops `page`. An empty All tab says no recipe uses every ingredient entered
  and links to the Any tab.

## Left to the builder

- Tab styling, consistent with the existing page.
- Exact empty-state wording beyond the facts above.

## Revision (2026-11-28): "All" became "Most"

On real data no recipe uses all 7 of a typical pantry, so the All tab was
empty. The user revised it: the second tab is labelled "Most of my
ingredients", filters nothing, and ranks by how many pantry ingredients a
recipe uses, then fewest to buy, then share, then name. A recipe using 5 of 7
still shows. API `mode` is now `"any" | "most"` (URL `mode=most`); both tabs
hold the same recipes, so `any_count`/`all_count` were removed and `count`
serves both. A recipe line now counts toward every pantry term it touches
("chicken breast" uses both "chicken" and "chicken breast").
