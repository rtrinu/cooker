// Slider ranges kept in the URL: a bound at its end of the scale means no
// limit and stays out of the URL.
import type { RangeValue } from '../components/RangeSlider'

export type Bounds = {
  min: number
  max: number
  step: number
}

export function readNumber(params: URLSearchParams, key: string, fallback: number) {
  const raw = params.get(key)
  if (raw === null || raw.trim() === '') {
    return fallback
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export function readRange(
  params: URLSearchParams,
  lowKey: string,
  highKey: string,
  bounds: Bounds,
): RangeValue {
  const low = readNumber(params, lowKey, bounds.min)
  const high = readNumber(params, highKey, bounds.max)
  const clampedHigh = Math.min(
    Math.max(high, bounds.min + bounds.step),
    bounds.max,
  )
  const clampedLow = Math.min(
    Math.max(low, bounds.min),
    clampedHigh - bounds.step,
  )
  return [clampedLow, clampedHigh]
}

export function writeRange(
  params: URLSearchParams,
  lowKey: string,
  highKey: string,
  [low, high]: RangeValue,
  bounds: Bounds,
) {
  if (low > bounds.min) {
    params.set(lowKey, String(low))
  } else {
    params.delete(lowKey)
  }
  if (high < bounds.max) {
    params.set(highKey, String(high))
  } else {
    params.delete(highKey)
  }
}

/** Whether a range is narrower than its whole scale. */
export function isNarrowed([low, high]: RangeValue, bounds: Bounds) {
  return low > bounds.min || high < bounds.max
}
