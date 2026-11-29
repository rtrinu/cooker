import type { FinderRecipe } from '../../api/client'

export function recipeHref(hit: FinderRecipe) {
  return `/recipes/${hit.recipe.slug ?? hit.recipe.id}`
}

// "3 of 4": how much of the recipe's ingredient list the pantry covers.
export function coverage(hit: FinderRecipe) {
  return `${hit.matched_ingredients} of ${hit.total_ingredients}`
}

export function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many
}

// Recipe and ingredient names as a cookbook would print them: no bracketed
// notes ("Breton Crêpes (Breton Galettes)" reads "Breton Crêpes").
export function clean(name: string) {
  return name.replace(/\s*\([^)]*\)/g, '').trim()
}

export function toBuy(hit: FinderRecipe) {
  const count = hit.missing.length
  return count === 0 ? 'nothing to buy' : `${count} to buy`
}
