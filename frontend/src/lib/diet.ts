// Dietary tags are estimated on the server from each recipe's ingredient
// lines. They say no blocking ingredient was found, never that a dish is
// certified, so every place that shows them also shows ESTIMATE_NOTE.

export const DIETS = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'dairy-free', label: 'Dairy-free' },
  { value: 'gluten-free', label: 'Gluten-free' },
  { value: 'nut-free', label: 'Nut-free' },
  { value: 'halal', label: 'Halal' },
] as const

const DIET_LABELS: Record<string, string> = Object.fromEntries(
  DIETS.map((diet) => [diet.value, diet.label]),
)

const CONTAINS_LABELS: Record<string, string> = {
  pork: 'Contains pork',
  alcohol: 'Contains alcohol',
  shellfish: 'Contains shellfish',
}

export const ESTIMATE_NOTE =
  'Estimated from the ingredient list, not certified. Halal means no pork, alcohol or gelatin was found; use halal meat. Check product labels for allergies, coeliac disease or kosher needs.'

/** Shown on a halal-tagged recipe that uses meat other than fish or seafood. */
export const HALAL_MEAT_NOTE =
  'Halal only if the meat is halal. Buy halal-certified meat for this recipe.'

/** Shown on a halal-tagged recipe with a cheese that may be set with rennet. */
export const HALAL_RENNET_NOTE =
  'Many cheeses are made with animal rennet. Choose cheese labelled halal or made with microbial or vegetable rennet.'

const CHEESE = /\b(?:cheese|cheeses|parmesan|parmigiano|pecorino|mozzarella|cheddar|gouda|gruyere|gruyère|brie|camembert|feta|provolone|romano|asiago|manchego|emmental|halloumi|fontina|havarti|monterey jack|colby|edam|gorgonzola|roquefort|stilton|comté|comte|swiss)\b/i
// Set with acid or cultures, not rennet, or not cheese at all.
const NO_RENNET =
  /\b(?:cream cheese|cheesecloth|ricotta|paneer|mascarpone|vegan[^,;]*|dairy[- ]free[^,;]*|plant[- ]based[^,;]*|nutritional yeast|swiss chard|swiss meringue|cottage cheese|queso blanco)\b/gi

/** Whether an ingredient line names a cheese that may be set with rennet. */
export function mayHaveRennet(wording: string) {
  return CHEESE.test(wording.replace(NO_RENNET, ' '))
}

/** Why an incomplete ingredient list is not to be relied on. */
export function incompleteNote(missing: string[]) {
  const shown = missing.slice(0, 5)
  const more = missing.length - shown.length
  const names = more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ')
  return `Ingredient list looks incomplete. The steps also mention ${names}.`
}

export function dietLabel(value: string) {
  return DIET_LABELS[value] ?? value
}

export function containsLabel(value: string) {
  return CONTAINS_LABELS[value] ?? `Contains ${value}`
}

/** Known diet tags from a comma-separated URL value, in display order. */
export function parseDiets(raw: string | null | undefined): string[] {
  const wanted = new Set(
    String(raw ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  )
  return DIETS.map((diet) => diet.value).filter((value) => wanted.has(value))
}

/** The URL value after switching one diet on or off. */
export function toggleDiet(selected: string[], value: string): string {
  const next = selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value]
  return parseDiets(next.join(',')).join(',')
}
