import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_ORIGIN ?? '',
})

export type RecipeList = components['schemas']['RecipeListOut']
export type RecipeDetail = components['schemas']['RecipeDetailOut']
export type Nutrition = components['schemas']['NutritionOut']
export type NutritionRanges = components['schemas']['NutritionRangesOut']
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
  kcalMin?: number
  kcalMax?: number
  proteinMin?: number
  proteinMax?: number
  page?: number
  pageSize?: number
}

export type NutritionLimits = Pick<
  RecipeQuery,
  'kcalMin' | 'kcalMax' | 'proteinMin' | 'proteinMax'
>

export async function getRecipes({
  q,
  category,
  cuisine,
  contributor,
  tag,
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
}

export async function getFinder({
  ingredients,
  mode = 'any',
  page = 1,
  pageSize = 20,
}: FinderQuery) {
  return unwrap(
    await api.GET('/api/recipes/finder', {
      params: {
        query: {
          ingredients,
          mode,
          page,
          page_size: pageSize,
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

const INGREDIENT_PAGE_SIZE = 100

export async function getAllIngredients() {
  // The API caps a page at 100 rows, so walk every page once and merge them.
  const first = await unwrap(
    await api.GET('/api/ingredients/', {
      params: { query: { page: 1, page_size: INGREDIENT_PAGE_SIZE } },
    }),
  )
  const pageCount = Math.ceil(first.count / INGREDIENT_PAGE_SIZE)
  if (pageCount <= 1) {
    return first
  }

  const rest = await Promise.all(
    Array.from({ length: pageCount - 1 }, async (_, index) => {
      return unwrap(
        await api.GET('/api/ingredients/', {
          params: {
            query: { page: index + 2, page_size: INGREDIENT_PAGE_SIZE },
          },
        }),
      )
    }),
  )

  return {
    ...first,
    items: [...first.items, ...rest.flatMap((page) => page.items)],
  }
}

export async function getNutritionHidden(query: RecipeQuery) {
  // How many recipes a nutrition filter drops only for having no figure.
  return unwrap(
    await api.GET('/api/recipes/nutrition-hidden', {
      params: {
        query: {
          q: query.q || undefined,
          category: query.category || undefined,
          cuisine: query.cuisine || undefined,
          kcal_min: query.kcalMin,
          kcal_max: query.kcalMax,
          protein_min: query.proteinMin,
          protein_max: query.proteinMax,
        },
      },
    }),
  )
}

export async function getStats() {
  return unwrap(await api.GET('/api/stats'))
}
