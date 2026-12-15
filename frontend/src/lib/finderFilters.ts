// The Finder's filters as they live in the URL.
import { parseDiets } from './diet'
import { NUTRITION_KEYS, nutritionFilterCount, nutritionLimits } from './nutritionBasis'

/** URL keys the finder's filters use; a new pantry search keeps them. */
export const FILTER_KEYS = ['diet', 'cuisine', ...NUTRITION_KEYS] as const

/** The finder API's filter arguments, read from the URL. */
export function finderFilters(params: URLSearchParams) {
  return {
    diet: parseDiets(params.get('diet')).join(',') || undefined,
    cuisine: params.get('cuisine') || undefined,
    ...nutritionLimits(params),
  }
}

export function activeFilterCount(params: URLSearchParams) {
  return (
    parseDiets(params.get('diet')).length +
    (params.get('cuisine') ? 1 : 0) +
    nutritionFilterCount(params)
  )
}
