// How long a recipe takes, as the server estimated it from the method (see
// backend/recipes/timing.py). Always shown as "About ...": it is a guess.

/** 45 → "45 min", 90 → "1 hr 30 min", 2880 → "2 days". */
export function formatMins(mins: number) {
  if (mins >= 2 * 24 * 60) return `${Math.round(mins / (24 * 60))} days`
  if (mins < 60) return `${mins} min`
  const hours = Math.floor(mins / 60)
  const rest = mins % 60
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`
}

/** "About 1 hr 30 min", or '' when there is no estimate. */
export function timeLabel(total: number | null | undefined) {
  return total ? `About ${formatMins(total)}` : ''
}

/** "including 4 hr waiting", or '' when little of it is waiting. */
export function waitLabel(wait: number | null | undefined) {
  return wait ? `including ${formatMins(wait)} waiting` : ''
}

/** The "Ready in" filter's choices, in minutes. */
export const READY_IN = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hr' },
  { value: 120, label: '2 hr' },
] as const

/** A known "Ready in" value from the URL, or undefined. */
export function parseMaxMins(raw: string | null | undefined) {
  const value = Number(raw)
  return READY_IN.some((choice) => choice.value === value) ? value : undefined
}
