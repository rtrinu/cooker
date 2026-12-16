import { Link } from 'react-router-dom'
import RecipeName from './RecipeName'
import type { FinderRecipe } from '../api/client'
import { allergenLabel } from '../lib/allergens'
import { incompleteNote } from '../lib/diet'
import { photoCaption } from '../lib/photo'
import { timeLabel } from '../lib/time'
import { taxonomyLabel } from '../lib/labels'
import { basisFigures } from '../lib/nutrition'
import type { Basis } from '../lib/nutritionBasis'

const MACROS = [
  ['kcal', 'kcal', ''],
  ['protein', 'protein_g', 'g'],
  ['fat', 'fat_g', 'g'],
  ['fiber', 'fiber_g', 'g'],
] as const

const SHOWN = 4

// One recipe as a ticket off the pass: what you'd still need to buy marked up
// top, what you have ticked below, the nutrition printed at the foot.
export default function FinderResultCard({
  hit,
  pantry,
  rank,
  basis,
}: {
  hit: FinderRecipe
  pantry: string
  rank: number
  // Whether the figures are the whole recipe's or per 100 g.
  basis: Basis
}) {
  const recipe = hit.recipe
  const target = recipe.slug ? `/recipes/${recipe.slug}` : `/recipes/${recipe.id}`
  const targetWithPantry = `${target}?pantry=${encodeURIComponent(pantry)}`
  const categoryLine = [recipe.category, recipe.cuisine]
    .filter(Boolean)
    .map(taxonomyLabel)
    .join(' · ')
  const missing = hit.missing.slice(0, SHOWN)
  const remaining = hit.missing.length - missing.length
  const coverage = Math.round(hit.pantry_coverage * 100)
  const figures = recipe.nutrition
    ? basisFigures(recipe.nutrition, recipe.servings, basis)
    : null

  return (
    <Link
      to={targetWithPantry}
      className="group block h-full outline-offset-8"
    >
      <article className="paper torn clip flex h-full flex-col px-6 pt-8 font-print text-[0.875rem] leading-normal transition-transform duration-300 ease-[var(--ease-out-expo)] [--torn-pad:1.5rem] group-hover:-translate-y-1 md:px-7">
        <p className="dots flex justify-between gap-3 border-b-2 print-rule border-dashed pb-2.5 text-[0.9375rem]">
          <span>No {String(rank).padStart(2, '0')}</span>
          <span>
            {[recipe.servings ? `Serves ${recipe.servings}` : '', timeLabel(recipe.total_mins)]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>

        {recipe.photo && (
          <div className="relative mt-4 aspect-[16/9] overflow-hidden bg-print/8">
            <img
              src={recipe.photo.url}
              alt=""
              title={photoCaption(recipe.photo)}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
            {recipe.photo.kind !== 'recipe' && (
              <span className="absolute left-2 top-2 bg-print px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-wide text-paper">
                Example
              </span>
            )}
          </div>
        )}

        <h3 className="h-title mt-4 text-[1.625rem]"><RecipeName name={recipe.name} /></h3>
        {categoryLine && (
          <p className="mt-1 text-[0.8125rem] uppercase tracking-wide text-print-soft">
            {categoryLine}
          </p>
        )}
        {recipe.allergens.length > 0 && (
          <p className="mt-2 text-[0.8125rem] text-stamp">
            <span className="font-bold uppercase">Contains</span>{' '}
            {recipe.allergens.map(allergenLabel).join(', ').toLowerCase()}
          </p>
        )}

        <div className="mt-4 flex items-baseline gap-2.5">
          {hit.missing.length === 0 ? (
            <span className="stamp rotate-[-6deg] border-[4px] px-3 font-serif text-[1.75rem] font-semibold normal-case tracking-normal text-stamp">
              Ready to cook
            </span>
          ) : (
            <>
              <span className="font-serif text-[2.75rem] font-semibold leading-[0.8] tabular-nums">
                {hit.missing.length}
              </span>
              <span className="font-bold uppercase">to buy</span>
            </>
          )}
        </div>

        {recipe.ingredients_incomplete && (
          <p className="mt-4 border-l-4 border-stamp pl-3 font-sans text-small font-semibold">
            {incompleteNote(recipe.missing_ingredients)}
          </p>
        )}

        <ul className="mt-4 space-y-1" aria-label="Still needed">
          {missing.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <BoxIcon />
              <span>
                <span className="marked">{item}</span>
              </span>
            </li>
          ))}
          {remaining > 0 && (
            <li className="pl-[1.6rem] text-print-soft">
              + {remaining} more to buy
            </li>
          )}
        </ul>

        <ul className="mt-2 space-y-0.5" aria-label="Matched ingredients">
          {hit.matched.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <TickIcon />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5">
          <div
            aria-hidden="true"
            className="h-2.5 border-[1.5px] border-print bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(255_90_46/0.7)_3px_5px)]"
          >
            <div
              className="meter-fill h-full bg-print"
              style={{ width: `${coverage}%` }}
            />
          </div>
          <p className="mt-1.5 text-[0.8125rem] font-bold uppercase">
            {hit.matched_ingredients} of {hit.total_ingredients} ingredients
          </p>
        </div>

        <div className="mt-auto pt-5">
          {figures ? (
            <dl className="grid grid-cols-4 gap-2 border-t-2 print-rule border-dashed pt-3">
              {MACROS.map(([label, field, unit]) => (
                <div key={label}>
                  <dt className="text-[0.75rem] uppercase text-print-soft">
                    {label}
                  </dt>
                  <dd className="font-bold tabular-nums">
                    {figures.mark}
                    {Math.round(figures.values[field])}
                    {unit}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="border-t-2 print-rule border-dashed pt-3 font-bold">
              {recipe.nutrition ? 'weight not measured' : 'kcal not measured'}
            </p>
          )}
          {figures && (
            <p className="mt-1 text-[0.75rem] uppercase text-print-soft">
              {figures.label}
            </p>
          )}

          <span className="print-link mt-2 -mb-2">
            Open the recipe
            <span
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-1"
            >
              →
            </span>
          </span>
        </div>
      </article>
    </Link>
  )
}

function TickIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="mt-[3px] shrink-0">
      <path
        d="M3 8.5 6.5 12 13 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function BoxIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="mt-[3px] shrink-0">
      <rect
        x="2.5"
        y="2.5"
        width="11"
        height="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  )
}
