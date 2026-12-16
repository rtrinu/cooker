import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_ORIGIN ?? '',
})

export type RecipeList = components['schemas']['RecipeListOut']
export type Nutrition = components['schemas']['NutritionOut']
export type FinderRecipe = components['schemas']['FinderRecipeOut']
export type Ingredient = components['schemas']['IngredientOut']

type ApiResult<T> = {
  data?: T
  error?: unknown
  response: Response
}

function unwrap<T>(result: ApiResult<T>): T {
  if (result.data !== undefined) {
    return result.data
  }

  const detail = (result.error as { detail?: string } | undefined)?.detail
  throw new Error(detail ?? `Request failed (${result.response.status})`)
}

export type RecipeQuery = {
  q?: string
  category?: string
  cuisine?: string
  contributor?: string
  tag?: string
  diet?: string
  // Comma-separated allergen codes none of which may be present.
  freeFrom?: string
  // Ready in at most this many minutes, by the estimate.
  maxMins?: number
  // What the limits apply to; the API's default is per serving.
  basis?: 'serving' | 'whole' | 'per100g'
  kcalMin?: number
  kcalMax?: number
  proteinMin?: number
  proteinMax?: number
  page?: number
  pageSize?: number
}

export type NutritionLimits = Pick<
  RecipeQuery,
  'basis' | 'kcalMin' | 'kcalMax' | 'proteinMin' | 'proteinMax'
>

export async function getRecipes({
  q,
  category,
  cuisine,
  contributor,
  tag,
  diet,
  freeFrom,
  maxMins,
  basis,
  kcalMin,
  kcalMax,
  proteinMin,
  proteinMax,
  page = 1,
  pageSize = 20,
}: RecipeQuery = {}) {
  return unwrap(
    await api.GET('/api/recipes/', {
      params: {
        query: {
          q: q || undefined,
          category: category || undefined,
          cuisine: cuisine || undefined,
          contributor: contributor || undefined,
          tag: tag || undefined,
          diet: diet || undefined,
          free_from: freeFrom || undefined,
          max_mins: maxMins,
          basis,
          kcal_min: kcalMin,
          kcal_max: kcalMax,
          protein_min: proteinMin,
          protein_max: proteinMax,
          page,
          page_size: pageSize,
        },
      },
    }),
  )
}

export async function getRecipeBySlug(slug: string) {
  // Old links and hand-entered recipes can use the numeric id instead of a
  // slug. The API keeps both routes, so pick the one the url matches.
  if (/^\d+$/.test(slug)) {
    return unwrap(
      await api.GET('/api/recipes/{recipe_id}', {
        params: { path: { recipe_id: Number(slug) } },
      }),
    )
  }

  return unwrap(
    await api.GET('/api/recipes/slug/{slug}', {
      params: { path: { slug } },
    }),
  )
}

// Both list every recipe using at least one pantry ingredient. "any" ranks by
// fewest ingredients to buy; "most" by how many pantry ingredients it uses.
export type FinderMode = 'any' | 'most'

export type FinderQuery = {
  ingredients: string
  mode?: FinderMode
  page?: number
  pageSize?: number
  // Rank only these recipes, in the order they hold among all the results.
  slugs?: string[]
  diet?: string
  freeFrom?: string
  maxMins?: number
  cuisine?: string
  // On the whole recipe or per 100 g, as `basis` says.
  basis?: 'whole' | 'per100g'
  kcalMin?: number
  kcalMax?: number
  proteinMin?: number
  proteinMax?: number
}

export async function getFinder({
  ingredients,
  mode = 'any',
  page = 1,
  pageSize = 20,
  slugs,
  diet,
  freeFrom,
  maxMins,
  cuisine,
  basis,
  kcalMin,
  kcalMax,
  proteinMin,
  proteinMax,
}: FinderQuery) {
  return unwrap(
    await api.GET('/api/recipes/finder', {
      params: {
        query: {
          ingredients,
          mode,
          page,
          page_size: pageSize,
          slugs: slugs?.length ? slugs.join(',') : undefined,
          diet: diet || undefined,
          free_from: freeFrom || undefined,
          max_mins: maxMins,
          cuisine: cuisine || undefined,
          basis,
          kcal_min: kcalMin,
          kcal_max: kcalMax,
          protein_min: proteinMin,
          protein_max: proteinMax,
        },
      },
    }),
  )
}

export async function getIngredientSuggestions(q: string) {
  return unwrap(
    await api.GET('/api/ingredients/suggestions', {
      params: { query: { q } },
    }),
  )
}

// Enough to browse and to spell-check against: past this, ingredients are
// mostly one-off names from a single imported recipe.
const POPULAR_INGREDIENTS = 2000

/** The most used ingredients, most used first, in one request. */
export async function getPopularIngredients() {
  return unwrap(
    await api.GET('/api/ingredients/popular', {
      params: { query: { limit: POPULAR_INGREDIENTS } },
    }),
  )
}

export async function getStats() {
  return unwrap(await api.GET('/api/stats'))
}
