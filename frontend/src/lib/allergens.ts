// The 14 major allergens UK and EU food law makes businesses declare. The
// server estimates which ones each recipe names (see backend/recipes/
// allergens.py); these are their codes, in its order, and how they read.

export const ALLERGENS = [
  { value: 'celery', label: 'Celery' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'crustaceans', label: 'Crustaceans' },
  { value: 'eggs', label: 'Eggs' },
  { value: 'fish', label: 'Fish' },
  { value: 'lupin', label: 'Lupin' },
  { value: 'milk', label: 'Milk' },
  { value: 'molluscs', label: 'Molluscs' },
  { value: 'mustard', label: 'Mustard' },
  { value: 'peanuts', label: 'Peanuts' },
  { value: 'sesame', label: 'Sesame' },
  { value: 'soya', label: 'Soya' },
  { value: 'sulphites', label: 'Sulphites' },
  { value: 'tree-nuts', label: 'Tree nuts' },
] as const

const LABELS: Record<string, string> = Object.fromEntries(
  ALLERGENS.map((allergen) => [allergen.value, allergen.label]),
)

export const ALLERGEN_NOTE =
  'Estimated from the ingredient list, not checked by a person. Packaged ingredients can contain allergens their names don’t show, and traces aren’t covered. Always check product labels.'

export function allergenLabel(value: string) {
  return LABELS[value] ?? value
}

/** Known allergen codes from a comma-separated URL value, in display order. */
export function parseAllergens(raw: string | null | undefined): string[] {
  const wanted = new Set(
    String(raw ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  )
  return ALLERGENS.map((allergen) => allergen.value).filter((value) => wanted.has(value))
}

/** The URL value after switching one allergen on or off. */
export function toggleAllergen(selected: string[], value: string): string {
  const next = selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value]
  return parseAllergens(next.join(',')).join(',')
}
