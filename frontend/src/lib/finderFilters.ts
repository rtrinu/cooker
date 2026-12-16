// The Finder's filters as they live in the URL.
import { parseAllergens } from './allergens'
import { parseDiets } from './diet'
import { parseMaxMins } from './time'
import { NUTRITION_KEYS, nutritionFilterCount, nutritionLimits } from './nutritionBasis'

/** URL keys the finder's filters use; a new pantry search keeps them. */
export const FILTER_KEYS = ['diet', 'free_from', 'max_mins', 'cuisine', ...NUTRITION_KEYS] as const

/** The finder API's filter arguments, read from the URL. */
export function finderFilters(params: URLSearchParams) {
  return {
    diet: parseDiets(params.get('diet')).join(',') || undefined,
    freeFrom: parseAllergens(params.get('free_from')).join(',') || undefined,
    maxMins: parseMaxMins(params.get('max_mins')),
    cuisine: params.get('cuisine') || undefined,
    ...nutritionLimits(params),
  }
}

export function activeFilterCount(params: URLSearchParams) {
  return (
    parseDiets(params.get('diet')).length +
    parseAllergens(params.get('free_from')).length +
    (parseMaxMins(params.get('max_mins')) ? 1 : 0) +
    (params.get('cuisine') ? 1 : 0) +
    nutritionFilterCount(params)
  )
}
