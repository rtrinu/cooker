// Arithmetic on a nutrition panel, free of UI imports so tests can load it.
import type { Nutrition } from '../api/client'
import type { Basis } from './nutritionBasis'

export type NutritionMacro = 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fiber_g'

export function hasNutritionWarning(nutrition: Nutrition, code: string) {
  return nutrition.warnings.includes(code)
}

export function isPartialNutrition(nutrition: Nutrition) {
  return (
    nutrition.method === 'computed' && hasNutritionWarning(nutrition, 'partial')
  )
}

export function nutrientsPer100g(
  nutrition: Nutrition,
  servings?: number | null,
): Record<NutritionMacro, number> | null {
  if (!nutrition.weight_g) {
    return null
  }
  // ``weight_g`` is the weight of the whole recipe. A panel with a serving
  // count is per serving, so scale it back up before dividing by that mass;
  // without one the panel already holds the whole recipe.
  const factor = (100 * (servings || 1)) / nutrition.weight_g
  return {
    kcal: nutrition.kcal * factor,
    protein_g: nutrition.protein_g * factor,
    carbs_g: nutrition.carbs_g * factor,
    fat_g: nutrition.fat_g * factor,
    fiber_g: nutrition.fiber_g * factor,
  }
}

export type BasisFigures = {
  values: Record<NutritionMacro, number>
  /** Printed before each value: "≥" for a lower bound, "~" for an estimate. */
  mark: '' | '≥' | '~'
  label: string
}

/**
 * A card's figures on the basis the page filters by. Whole-recipe totals of a
 * partly measured panel are lower bounds; per 100 g they are only estimates,
 * since the unmeasured lines add weight as well as calories. Null when the
 * panel has no weight to divide by.
 */
export function basisFigures(
  nutrition: Nutrition,
  servings: number | null | undefined,
  basis: Basis,
): BasisFigures | null {
  const partial = isPartialNutrition(nutrition)
  if (basis === 'per100g') {
    const values = nutrientsPer100g(nutrition, servings)
    return values && { values, mark: partial ? '~' : '', label: 'Per 100 g' }
  }
  const factor = servings || 1
  return {
    values: {
      kcal: nutrition.kcal * factor,
      protein_g: nutrition.protein_g * factor,
      carbs_g: nutrition.carbs_g * factor,
      fat_g: nutrition.fat_g * factor,
      fiber_g: nutrition.fiber_g * factor,
    },
    mark: partial ? '≥' : '',
    label: 'Whole recipe',
  }
}
