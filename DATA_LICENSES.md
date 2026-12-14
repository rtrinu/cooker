# Data sources and commercial use

Every nutrition record stores its `source`, `source_id`, `retrieved_at`,
`license`, and `attribution`. The licence is part of the data, not a
README-only claim, so an export cannot quietly drop it.

## Summary

| Source | Licence | Commercial use | Obligations | Status in Cooker |
| --- | --- | --- | --- | --- |
| USDA FoodData Central | CC0 1.0 | Yes | None; attribution requested | In use |
| UK CoFID (McCance & Widdowson) | Open Government Licence v3.0 | Yes | Attribute the source and Crown copyright | Planned |
| Open Food Facts | ODbL 1.0 (database), DbCL 1.0 (contents), CC BY-SA (photos) | Yes | Attribution and share-alike on a publicly used derivative database | Not enabled |

## USDA FoodData Central

USDA publishes FoodData Central under CC0 1.0. It is public domain, is not
copyrighted, and can be copied, adapted, and redistributed commercially
without permission. The USDA asks users to name FoodData Central as the source
and, when possible, to tell USDA about products that use the data.

The importer writes this attribution onto every USDA row:

> U.S. Department of Agriculture, Agricultural Research Service. FoodData
> Central, 2019. fdc.nal.usda.gov.

## UK CoFID

CoFID is published under the Open Government Licence v3.0. Commercial use,
adaptation, and combination with other data are permitted. Any public use
must acknowledge the source and Crown copyright. The required statement is
stored with each CoFID row.

Do not use the separate Quadram Institute API as a shortcut unless its terms
have been reviewed: it is a different source with different terms from the
GOV.UK download.

## Open Food Facts

Open Food Facts is not a public-domain source. The database is under the Open
Database License 1.0 (ODbL), individual contents are under the Database
Contents License 1.0 (DbCL), and photos are under CC BY-SA. Commercial use is
permitted, but:

1. Open Food Facts must be attributed wherever its data is shown.
2. If a publicly used database is derived from the OFDb, the share-alike term
   requires that derivative database to be offered under the ODbL.
3. Combining OFDb data with other databases is only allowed when the other
   sources permit that redistribution.
4. API callers must send a descriptive `User-Agent` and respect rate limits.

Because of the share-alike term, Open Food Facts is deliberately **not**
merged into the main proprietary ingredient database. `nutrition_sources.py`
marks it `share_alike=True`, and `COMMERCIALLY_CLEAR_SOURCES` excludes it. If
branded products are added later, the OFDb-derived rows must stay separable
and the ODbL obligations must be accepted for that subset, or separate
permission must be obtained.

## Recipe corpora

Recipe provenance is stored separately on `Recipe.license` and
`Recipe.attribution`. The Open Recipe Archive, Public Domain Recipes and USDA
Team Nutrition importers only accept public-domain or Unlicense content. See
`backend/recipes/openrecipearchive.py`,
`backend/recipes/public_domain_recipes.py`, and
`backend/recipes/management/commands/import_openrecipearchive.py`.

### Kaggle 64K Dishes (licence unverified)

`import_kaggle64k` loads `recipes_extended.csv` from the Kaggle dataset
`wafaaelhusseini/extended-recipes-dataset-64k-dishes`, an annotated copy of
`prashantsingh001/recipes-dataset-64k-dishes`. It was added at the owner's
request, knowing the points below.

- Kaggle lists both datasets as CC0, but that is the uploader's own label.
  The extended dataset's description also says it used the base data "under
  its stated license (CC BY 4.0)", which contradicts the CC0 label.
- Neither dataset names where the recipes came from. The descriptions and
  directions read like a scrape of a commercial recipe website, and a scraper
  cannot place someone else's text in the public domain.
- Each imported recipe therefore stores `license = "unverified: Kaggle CC0
  claim"` and an attribution that says the original authors are not named.
  The rows live in their own `kaggle-64k` source and collection, so they can
  be removed with `import_kaggle64k --reset` without touching anything else.

Before a commercial or public launch, either confirm the original source and
its terms or remove this collection.

The dataset's generated annotations (cuisine, course, diet flags, estimated
times, difficulty, health score) are not imported. A sample check found the
diet flags contradicted by the recipe's own ingredients for at least 19% of
"gluten-free" recipes, 11% of "vegan" and 7% of "vegetarian" ones, and its
halal and kosher flags only test for pork and shellfish. Cooker estimates its
own dietary tags instead (`backend/recipes/diet.py`, `compute_diet`).

## Dietary tags

Dietary tags (vegetarian, vegan, dairy-free, gluten-free, nut-free) are
estimated from each recipe's ingredient lines. A tag means no blocking
ingredient was found; it is never a certification, and processed ingredients
such as a bottled sauce are not looked inside. Halal and kosher are not
estimated at all, because they depend on slaughter, certification and how
meat and dairy are combined. Recipes instead list "contains pork", "contains
alcohol" or "contains shellfish" when a line clearly names one. The UI shows
these as estimates and tells users to check product labels.

This document is an engineering summary, not legal advice. Review the current
licence text before a commercial launch, especially if Open Food Facts is
enabled.
