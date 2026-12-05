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

export function kcalLabel(
  r: NutritionRanges | null | undefined,
  basis: 'serving' | 'dish' = 'serving',
): string {
  const kcal = span(r?.[basis]?.kcal)
  if (!r || r.status === 'insufficient' || !kcal) {
    return 'not enough data'
  }
  return `${spanText(kcal, 'kcal')} · ${r.status === 'calculated' ? 'calculated' : 'estimated'}`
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
