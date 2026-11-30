# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Home cooks** at home deciding what to make from what is already in the kitchen.
- **Beginners and students** who need a meal they can actually make with few ingredients and little experience, without having to plan or shop first.
- **Nutrition-minded cooks** who choose meals partly on nutrition and want numbers they can trust.

The job: "I have these things; what can I cook, and what is it going to give me?"

## Product Purpose

Cooker turns a list of what you have into a ranked list of recipes you can make, with honest nutrition for each. Success is a user who types their pantry, picks the closest match, and cooks it, knowing exactly what is missing and what the meal contains.

## Positioning

- **Pantry-first ranking.** Users start from their ingredients, not a search term. Recipes are ranked by weighted ingredient coverage, and missing ingredients always stay visible.
- **Trustworthy nutrition.** Nutrition is computed from sourced reference data (USDA FoodData Central), with the source and licence recorded on each row. When coverage is incomplete, the uncertainty is shown rather than hidden.

## Operating Context

- No account and no quantities: users type ingredient names, with tolerance for typos and aliases, ghost-text completion and comma-separated entries.
- Routes: `/` (pantry hero, stats, featured recipes), `/finder` (ranked by pantry coverage, with match tabs), `/recipes` (search plus category, cuisine and nutrition filters), `/recipes/:slug` (detail, source attribution, nutrition facts), plus a data/sources page.
- Stack: React 19, TypeScript, Vite and Tailwind v4 frontend; Django and Django Ninja API with an OpenAPI-generated client.

## Capabilities and Constraints

- Ingredient matching uses a shared ingredient index with aliases and suggestions for close spellings.
- Nutrition filters account for uncertainty when a recipe's ingredient lines are only partly matched.
- Recipes come only from public-domain or openly licensed collections (e.g. USDA Team Nutrition), with attribution stored per recipe.
- **Open:** the user signalled further constraints but did not specify them. Ask before assuming brand, accessibility, locale or units requirements.

## Evidence on Hand

- Data provenance and licensing: `DATA_LICENSES.md`, with per-row `source`, `license` and `attribution` fields.
- Live counts of recipes, ingredients and categories come from the stats API. Never hard-code or invent these numbers.
- No testimonials, user counts, press or partnerships exist. Do not fabricate them.

## Product Principles

1. **Start from what they have.** The pantry is the entry point; every surface should keep it one step away.
2. **Show what's missing.** Never hide gaps in ingredients or in nutrition data; partial is fine if it is labelled.
3. **Provenance is part of the product.** Source and licence travel with the data and stay visible to the user.
4. **Beginner-safe.** No sign-up, no quantities, forgiving input; a first-time cook should succeed on the first try.
