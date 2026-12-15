import { Link } from 'react-router-dom'
import type { NutritionLimits, RecipeList } from '../api/client'
import { taxonomyLabel } from '../lib/labels'
import {
  isPartialNutrition,
  isWholeRecipe,
  nutritionFlagLabel,
} from '../lib/nutrition'

// One line on the menu card.
export default function RecipeListItem({
  recipe,
  limits,
}: {
  recipe: RecipeList
  // The active nutrition filters; flags are worded against them and shown
  // only when they are given.
  limits?: NutritionLimits
}) {
  const target = recipe.slug ? `/recipes/${recipe.slug}` : `/recipes/${recipe.id}`
  const partial = recipe.nutrition ? isPartialNutrition(recipe.nutrition) : false
  const flags = limits
    ? recipe.nutrition_flags
        .map((code) => nutritionFlagLabel(code, limits))
        .filter((label): label is string => label !== null)
    : []
  const facets = [recipe.category, recipe.cuisine]
    .filter(Boolean)
    .map(taxonomyLabel)

  return (
    <Link
      to={target}
      className="group grid min-h-16 gap-x-6 gap-y-1.5 px-5 py-4 transition-colors -outline-offset-3 hover:bg-mark/10 focus-visible:bg-mark/10 md:grid-cols-[minmax(0,1fr)_auto] md:items-baseline md:px-8 md:py-5"
    >
      <h3 className="h-title min-w-0 text-[clamp(1.3125rem,1.15rem+0.5vw,1.625rem)]">
        {recipe.name}
      </h3>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-print text-[0.8125rem] uppercase tracking-wide text-print-soft md:justify-end">
        {recipe.nutrition ? (
          <span className="font-bold text-print tabular-nums">
            {partial ? '≥ ' : ''}
            {Math.round(recipe.nutrition.kcal)} kcal ·{' '}
            {partial ? '≥ ' : ''}
            {Math.round(recipe.nutrition.protein_g)} g protein
            {isWholeRecipe(recipe.servings) ? ' · whole recipe' : ''}
          </span>
        ) : (
          <span>kcal not measured</span>
        )}
        {flags.map((label) => (
          <span key={label} className="normal-case tracking-normal">
            {label}
          </span>
        ))}
        {facets.length > 0 && <span>{facets.join(' · ')}</span>}
        <span
          aria-hidden="true"
          className="font-sans text-lead leading-none text-print transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1"
        >
          →
        </span>
      </div>
    </Link>
  )
}
