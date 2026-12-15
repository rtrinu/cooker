// Oil for frying is left out of nutrition on purpose: most of it stays in
// the pan, and how much the food soaks up depends on the food, the heat and
// the time, so no amount on the card would be right.

const FRYING = /\bfor (?:deep[- ]|shallow[- ]|pan[- ])?frying\b|\bdeep[- ]?fry(?:ing)?\b|\bfor (?:the )?fryer\b/i
const FAT = /\b(?:oil|shortening|lard|fat|ghee|dripping)s?\b/i

/** Whether an ingredient line is fat for frying, which nutrition skips. */
export function isFryingFat(wording: string) {
  return FRYING.test(wording) && FAT.test(wording)
}

export const FRYING_NOTE =
  'Oil for frying isn’t counted. How much the food soaks up varies with the food, the heat and the time. To know what you used, measure the oil before and after frying.'
