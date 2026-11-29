# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Home cooks. Two groups matter most:

- **Beginners and students** with a few staples and limited confidence, who
  need recipes they can actually make from what they already have.
- **People who choose food by its nutrition**, who want recipes that meet the
  nutrition they're after and need those numbers to be trustworthy.

The everyday situation is deciding what to cook from what's in the cupboard
and fridge.

## Product Purpose

Cooker finds recipes from the ingredients you already have and ranks them by
how little you would need to buy. It also lets people filter recipes by
nutrition. Success is someone going from "what's in the cupboard" to a recipe
they can cook, with nothing on the page they can't trust.

Cooker is intended as a public product.

## Positioning

Recipes are ranked by what you already have: closest first, with what's
missing named. Nutrition is never invented: figures come from the recipe or
from sourced ingredient data, every nutrition record carries its source and
licence, and a missing panel means nobody measured it.

## Operating Context

- **Finder:** type or tap the ingredients you have. Matching tolerates plurals,
  spellings, aliases and typos, with inline completion. Results come in two
  views: recipes that use any of your ingredients, and recipes that use most
  of them.
- **Recipes:** browse all recipes and open a recipe's own page.
- **Nutrition filters:** filter by nutrition, handling recipes whose panels
  are uncertain or incomplete without pretending they are known.
- **Data & licences page:** where the data comes from and on what terms.
- **Public API:** a documented REST API with an OpenAPI schema
  (`/api/docs`, `/api/openapi.json`).

## Capabilities and Constraints

- Stack in the repository: Django (Django Ninja API) backend, React 19 +
  TypeScript + Vite + Tailwind CSS v4 frontend.
- Recipe data comes from public-domain and openly licensed collections
  (for example, USDA Team Nutrition recipes and a public-domain recipe
  collection). Nutrition data: USDA FoodData Central (CC0) in use; UK CoFID
  planned; Open Food Facts not enabled. See `DATA_LICENSES.md`.
- The site currently has no accounts and no tracking, and its copy says so.
  This is current behaviour, not a commitment the owner has made binding.
- Undecided: how the public API figures in the product's future; any
  accessibility standard beyond good practice.

## Brand Commitments

- Name: Cooker.
- **Never invent nutrition.** Show nutrition only when it was measured or
  derived from sourced data, and say plainly when it's missing.
- Voice in existing copy: plain, direct and specific ("Cook from what you
  have", "No panel means nobody measured it").

## Evidence on Hand

- Real recipe data in the database. The local development copy holds about
  30 recipes; production is larger. No recipe count, coverage or speed claim
  has been confirmed for marketing use.
- Data provenance and licences: `DATA_LICENSES.md`.
- No testimonials, users, press, case studies or partner logos exist. Do
  not fabricate any.

## Product Principles

1. Start from what people have, not from what they'd have to buy.
2. Never present a number nobody measured: an honest gap beats a confident
   guess.
3. Make the first recipe reachable for a beginner with a few staples.
4. Show what's missing, not only what matches.
