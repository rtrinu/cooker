import { Link } from 'react-router-dom'
import RecipeName from './RecipeName'
import type { NutritionLimits, RecipeList } from '../api/client'
import { taxonomyLabel } from '../lib/labels'
import { basisFigures, nutritionFlagLabel } from '../lib/nutrition'
import type { Basis } from '../lib/nutritionBasis'

// One line on the menu card.
export default function RecipeListItem({
  recipe,
  limits,
  basis,
}: {
  recipe: RecipeList
  // Whether the figures are the whole recipe's or per 100 g.
  basis: Basis
  // The active nutrition filters; flags are worded against them and shown
  // only when they are given.
  limits?: NutritionLimits
}) {
  const target = recipe.slug ? `/recipes/${recipe.slug}` : `/recipes/${recipe.id}`
  const figures = recipe.nutrition
    ? basisFigures(recipe.nutrition, recipe.servings, basis)
    : null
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
        <RecipeName name={recipe.name} />
      </h3>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-print text-[0.8125rem] uppercase tracking-wide text-print-soft md:justify-end">
        {figures ? (
          <span className="font-bold text-print tabular-nums">
            {figures.mark && `${figures.mark} `}
            {Math.round(figures.values.kcal)} kcal ·{' '}
            {figures.mark && `${figures.mark} `}
            {Math.round(figures.values.protein_g)} g protein ·{' '}
            {figures.label.toLowerCase()}
          </span>
        ) : (
          <span>{recipe.nutrition ? 'weight not measured' : 'kcal not measured'}</span>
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
