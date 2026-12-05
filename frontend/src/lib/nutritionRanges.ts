// Nutrition as calculated or estimated low-high ranges. Kept apart from
// ./nutrition so it has no runtime imports and the node tests can load it.
import type { NutritionRanges } from '../api/client'

type Span = [number, number]

function span(value: number[] | undefined): Span | null {
  return value && value.length === 2 ? [value[0], value[1]] : null
}

// Ranges are what the API publishes only once the owner switches them on.
export function rangesLive(r: NutritionRanges | null | undefined): boolean {
  return r?.live === true
}

export function spanText([low, high]: Span, unit: string): string {
  const a = Math.round(low)
  const b = Math.round(high)
  return a === b ? `${a} ${unit}` : `${a}–${b} ${unit}`
}

// A per-serving figure is estimated whenever the serving count was, even when
// every line of the dish was calculated.
export function isEstimated(r: NutritionRanges, basis: 'serving' | 'dish' = 'serving'): boolean {
  return r.status !== 'calculated' || (basis === 'serving' && r.servings_estimated === true)
}

export function kcalLabel(
  r: NutritionRanges | null | undefined,
  basis: 'serving' | 'dish' = 'serving',
): string {
  const kcal = span(r?.[basis]?.kcal)
  if (!r || r.status === 'insufficient' || !kcal) {
    return 'not enough data'
  }
  return `${spanText(kcal, 'kcal')} · ${isEstimated(r, basis) ? 'estimated' : 'calculated'}`
}

// The homepage ticket's calorie line, or null while ranges aren't live (the
// ticket then keeps its single figure).
export function landingKcalText(r: NutritionRanges | null | undefined): string | null {
  if (!rangesLive(r)) {
    return null
  }
  return kcalLabel(r).replace(' kcal · ', ' kcal a serving · ')
}

export function servingsText(r: NutritionRanges): string {
  const count = span(r.servings) ?? [1, 1]
  if (!r.servings_estimated) {
    return `${Math.round(count[0])} servings`
  }
  const low = Math.round(count[0])
  const high = Math.round(count[1])
  return `≈${low === high ? low : `${low}–${high}`} servings (estimated)`
}

type OldFigures = {
  kcal?: number | null
  protein_g?: number | null
  carbs_g?: number | null
  fat_g?: number | null
  fiber_g?: number | null
} | null | undefined

export type RangeFacts = {
  kcal: string
  protein: string
  carbs: string
  fat: string
  fiber: string
  label: 'calculated' | 'estimated'
}

// The homepage's per-serving figures. Before ranges are live they are the old
// single numbers; once live the single numbers go and the ranges (or nothing,
// when there is not enough data) take their place.
export function landingFigures(n: OldFigures, r: NutritionRanges | null | undefined) {
  if (!rangesLive(r) || !r) {
    return {
      kcal: n?.kcal ?? null,
      protein: n?.protein_g ?? null,
      carbs: n?.carbs_g ?? null,
      fat: n?.fat_g ?? null,
      fiber: n?.fiber_g ?? null,
      rangeFacts: null as RangeFacts | null,
    }
  }
  const text = (field: string) => {
    const value = span(r.serving?.[field])
    return value ? spanText(value, '').trim() : '–'
  }
  const rangeFacts: RangeFacts | null = r.status === 'insufficient' || !span(r.serving?.kcal)
    ? null
    : {
        kcal: text('kcal'),
        protein: text('protein_g'),
        carbs: text('carbs_g'),
        fat: text('fat_g'),
        fiber: text('fiber_g'),
        label: isEstimated(r) ? 'estimated' : 'calculated',
      }
  return { kcal: null, protein: null, carbs: null, fat: null, fiber: null, rangeFacts }
}
