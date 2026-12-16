// Calorie and protein limits work on one of two bases, both of which judge
// almost every recipe: per 100 g (the default, which compares a light salad
// with a rich bake whatever the batch size) or the whole dish. Few recipes say
// how many they serve, so a per-serving limit could judge almost none.
import { readRange, type Bounds } from './range'

export type Basis = 'whole' | 'per100g'

export const BASES: { value: Basis; label: string }[] = [
  { value: 'per100g', label: 'Per 100 g' },
  { value: 'whole', label: 'Whole recipe' },
]

// The top of each scale means no limit. Per 100 g: most recipes fall under
// 600 kcal and 30 g protein; whole recipes under 5,000 kcal and 200 g.
export const BOUNDS: Record<Basis, { kcal: Bounds; protein: Bounds }> = {
  whole: {
    kcal: { min: 0, max: 5000, step: 100 },
    protein: { min: 0, max: 200, step: 5 },
  },
  per100g: {
    kcal: { min: 0, max: 600, step: 10 },
    protein: { min: 0, max: 30, step: 1 },
  },
}

export const NUTRITION_KEYS = [
  'basis',
  'kcal_min',
  'kcal_max',
  'protein_min',
  'protein_max',
] as const

export function readBasis(params: URLSearchParams): Basis {
  return params.get('basis') === 'whole' ? 'whole' : 'per100g'
}

/** The API's nutrition arguments from the URL; a bound at its end is none. */
export function nutritionLimits(params: URLSearchParams) {
  const basis = readBasis(params)
  const { kcal, protein } = BOUNDS[basis]
  const [kcalMin, kcalMax] = readRange(params, 'kcal_min', 'kcal_max', kcal)
  const [proteinMin, proteinMax] = readRange(params, 'protein_min', 'protein_max', protein)
  return {
    basis,
    kcalMin: kcalMin > kcal.min ? kcalMin : undefined,
    kcalMax: kcalMax < kcal.max ? kcalMax : undefined,
    proteinMin: proteinMin > protein.min ? proteinMin : undefined,
    proteinMax: proteinMax < protein.max ? proteinMax : undefined,
  }
}

/** How many of calories and protein have a limit set (0 to 2). */
export function nutritionFilterCount(params: URLSearchParams) {
  const limits = nutritionLimits(params)
  return (
    (limits.kcalMin !== undefined || limits.kcalMax !== undefined ? 1 : 0) +
    (limits.proteinMin !== undefined || limits.proteinMax !== undefined ? 1 : 0)
  )
}
