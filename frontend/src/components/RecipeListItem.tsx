import { Link } from 'react-router-dom'
import PhotoThumb from './PhotoThumb'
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
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))

  // Fixed columns, so every line's calories sit at the same place: photo,
  // name, category, calories (right-aligned), arrow. Small screens stack them.
  return (
    <Link
      to={target}
      className="group grid min-h-16 gap-x-6 gap-y-1.5 px-5 py-4 transition-colors -outline-offset-3 hover:bg-mark/10 focus-visible:bg-mark/10 md:grid-cols-[4rem_minmax(0,1fr)_15rem_12.5rem_1.25rem] md:items-center md:px-8 md:py-5"
    >
      <PhotoThumb photo={recipe.photo} />
      <h3 className="h-title min-w-0 text-[clamp(1.3125rem,1.15rem+0.5vw,1.625rem)]">
        <RecipeName name={recipe.name} />
      </h3>
      <span
        title={facets.join(' · ')}
        className="min-w-0 truncate font-print text-[0.8125rem] uppercase tracking-wide text-print-soft"
      >
        {facets.join(' · ')}
      </span>
      <span className="flex flex-col gap-1 font-print text-[0.8125rem] uppercase tracking-wide text-print-soft md:items-end md:text-right">
        {figures ? (
          <span className="whitespace-nowrap font-bold text-print tabular-nums">
            {figures.mark === '≥' && '≥ '}
            {Math.round(figures.values.kcal)} kcal · {figures.label.toLowerCase()}
          </span>
        ) : (
          <span>{recipe.nutrition ? 'weight not measured' : 'kcal not measured'}</span>
        )}
        {flags.map((label) => (
          <span key={label} className="normal-case tracking-normal">
            {label}
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className="hidden font-sans text-lead leading-none text-print transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1 md:block"
      >
        →
      </span>
    </Link>
  )
}
