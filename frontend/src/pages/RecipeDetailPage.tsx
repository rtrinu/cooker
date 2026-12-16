import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getRecipeBySlug } from '../api/client'
import { Breadcrumb } from '../components/PageHero'
import PhotoPrint from '../components/PhotoPrint'
import { ButtonLink } from '../components/Button'
import { ErrorState, RecipeSkeleton } from '../components/DataState'
import NutritionFacts from '../components/NutritionFacts'
import {
  containsLabel,
  dietLabel,
  ESTIMATE_NOTE,
  HALAL_MEAT_NOTE,
  HALAL_RENNET_NOTE,
  mayHaveRennet,
  incompleteNote,
} from '../lib/diet'
import { ALLERGEN_NOTE, allergenLabel } from '../lib/allergens'
import { FRYING_NOTE, isFryingFat } from '../lib/frying'
import { licenseLabel, taxonomyLabel } from '../lib/labels'
import { formatWeight, nutritionWarnings } from '../lib/nutrition'
import { splitPantry, termsTouch } from '../lib/pantry'
import { timeLabel, waitLabel } from '../lib/time'
import { usePageTitle } from '../lib/usePageTitle'
import { plainName } from '../lib/recipeName'
import RecipeName from '../components/RecipeName'

// A pantry term covers a line when it touches either the recipe's wording
// ("ketchup") or the food it was matched to ("Catsup"). Plain water and ice
// are in every kitchen, whatever the pantry says.
function haveLine(
  term: string,
  item: { display_name: string; household?: boolean; ingredient: { name: string } },
) {
  return (
    Boolean(item.household) ||
    termsTouch(term, item.display_name) ||
    termsTouch(term, item.ingredient.name)
  )
}

export default function RecipeDetailPage() {
  const { slug = '' } = useParams()
  const [searchParams] = useSearchParams()
  const pantry = searchParams.get('pantry') ?? ''
  const pantryTerms = splitPantry(pantry)
  const recipe = useQuery({
    queryKey: ['recipe', slug],
    queryFn: () => getRecipeBySlug(slug),
    enabled: Boolean(slug),
  })
  usePageTitle(recipe.data ? plainName(recipe.data.name) : undefined)

  if (recipe.isPending) {
    return (
      <section className="min-h-[60svh]">
        <div className="shell pb-12 pt-6">
          <RecipeSkeleton />
        </div>
      </section>
    )
  }

  if (recipe.isError) {
    return (
      <section className="min-h-[60svh]">
        <div className="shell pt-12 md:pt-16">
          <ErrorState
            message={(recipe.error as Error).message}
            onRetry={() => recipe.refetch()}
          />
          <p className="mt-8 text-small">
            <Link to="/recipes" className="text-link inline-flex min-h-11 items-center">
              Back to recipes
            </Link>
          </p>
        </div>
      </section>
    )
  }

  const data = recipe.data
  const steps = data.directions
    .split('\n')
    .map((step) => step.trim())
    .filter(Boolean)
  // The source's own prep and cook times where it gave them, otherwise the
  // estimate from the method.
  const sourceTiming = [
    data.prep_mins ? `${data.prep_mins} min prep` : '',
    data.cook_mins ? `${data.cook_mins} min cook` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const estimate = timeLabel(data.total_mins)
  const wait = waitLabel(data.wait_mins)
  const timing =
    sourceTiming || (estimate && (wait ? `${estimate}, ${wait}` : estimate))
  const meta = [
    data.servings ? `Serves ${data.servings}` : '',
    data.serving_size,
    timing,
    data.cuisine ? taxonomyLabel(data.cuisine) : '',
  ].filter(Boolean)
  const nutritionFlags = data.nutrition
    ? nutritionWarnings(data.nutrition)
    : []
  const nutritionPrimary =
    nutritionFlags.find(
      (flag) =>
        flag.code === 'macro-mismatch' ||
        flag.code === 'implausible-energy-density',
    ) ??
    nutritionFlags.find((flag) => flag.code === 'partial') ??
    nutritionFlags.find((flag) => flag.code === 'low-confidence') ??
    null
  const nutritionNotes = nutritionFlags.filter(
    (flag) => flag !== nutritionPrimary,
  )
  const nutritionNote = data.nutrition
    ? data.nutrition.method === 'computed'
      ? 'Calculated from the ingredient list, not a lab test.'
      : 'From the recipe’s printed nutrition panel.'
    : ''
  const pantryActive = pantryTerms.length > 0
  const cheese = data.ingredients.some((line) =>
    mayHaveRennet(line.display_name || line.ingredient.name),
  )
  const fries = data.ingredients.some((line) =>
    isFryingFat(`${line.display_name} ${line.ingredient.name}`),
  )
  const pantryMissing = data.ingredients.filter(
    (item) =>
      !pantryTerms.some((term) => haveLine(term, item)),
  )
  const resultHref = pantryActive
    ? `/finder?ingredients=${encodeURIComponent(pantry)}`
    : '/recipes'
  const taxonomy = [
    ...new Set(
      [data.category, data.cuisine, ...data.tags]
        .filter((value) => value.length > 0)
        .map(taxonomyLabel),
    ),
  ]
  const attribution =
    data.attribution ||
    [data.contributor, data.source_title, data.source_year]
      .filter(Boolean)
      .join(' — ')
  const hasSource = Boolean(
    attribution || data.source_url || data.source_title || data.license,
  )

  return (
    <article>
      <section>
        <div className="shell pb-12 pt-6 md:pb-16">
          <Breadcrumb
            trail={[{ to: '/recipes', label: 'Recipes' }]}
            current={plainName(data.name)}
          />

          <header className="mt-4 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <h1 className="hero-rise h-poster max-w-[18ch] text-cream">
                <RecipeName name={data.name} />
              </h1>

              {data.description && (
                <p className="mt-6 max-w-[52ch] text-lead text-cream">
                  {data.description}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <ButtonLink to={resultHref} tone="quiet">
                  {pantryActive ? 'Back to results' : 'Browse all recipes'}
                </ButtonLink>
                {meta.length > 0 && (
                  <p className="meta-chip">{meta.join(' · ')}</p>
                )}
              </div>
            </div>
            {data.photo && (
              <PhotoPrint photo={data.photo} name={plainName(data.name)} />
            )}
          </header>
        </div>
      </section>

      <section className="pb-[clamp(4.5rem,9vw,8rem)] pt-6">
        <div className="shell grid items-start gap-14 lg:grid-cols-12 lg:gap-10">
          <aside className="space-y-14 lg:col-span-5">
            <IngredientsTicket
              ingredients={data.ingredients}
              pantryActive={pantryActive}
              pantryTerms={pantryTerms}
              missing={pantryMissing}
              incomplete={
                data.ingredients_incomplete
                  ? incompleteNote(data.missing_ingredients)
                  : ''
              }
              servingLine={[
                data.servings ? `Serves ${data.servings}` : '',
                data.serving_size,
              ]
                .filter(Boolean)
                .join(' · ')}
            />

            <section
              aria-labelledby="allergens-heading"
              className="paper rotate-[0.2deg] px-6 py-7 md:px-8"
            >
              <h2 id="allergens-heading" className="h-title">
                Allergens
              </h2>
              {data.allergens.length > 0 ? (
                <>
                  <p className="mt-4 text-small font-semibold">Contains</p>
                  <ul className="mt-2 flex flex-wrap gap-2 font-print text-[0.8125rem] font-bold uppercase tracking-wide">
                    {data.allergens.map((item) => (
                      <li
                        key={item}
                        className="px-3 py-2 text-stamp shadow-[inset_0_0_0_2px_var(--color-stamp)]"
                      >
                        {allergenLabel(item)}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 text-small font-semibold">
                    {data.category
                      ? `${taxonomyLabel(data.category)} recipes without:`
                      : 'Recipes without:'}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-small">
                    {data.allergens.map((item) => {
                      const query = new URLSearchParams({ free_from: item })
                      if (data.category) query.set('category', data.category)
                      return (
                        <li key={item}>
                          <Link to={`/recipes?${query}`} className="print-link">
                            {allergenLabel(item).toLowerCase()}{' '}
                            <span aria-hidden="true">→</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className="mt-4 text-small font-semibold">
                  {data.ingredients_incomplete
                    ? 'None found, but this ingredient list looks incomplete, so it can’t be relied on.'
                    : 'None of the 14 major allergens found in the ingredient list.'}
                </p>
              )}
              <p className="mt-4 text-small text-print-soft">{ALLERGEN_NOTE}</p>
            </section>

            {(data.diet.length > 0 || data.diet_contains.length > 0) && (
              <section
                aria-labelledby="diet-heading"
                className="paper -rotate-[0.3deg] px-6 py-7 md:px-8"
              >
                <h2 id="diet-heading" className="h-title">
                  Diet
                </h2>
                <ul className="mt-4 flex flex-wrap gap-2 font-print text-[0.8125rem] font-bold uppercase tracking-wide">
                  {data.diet.map((item) => (
                    <li key={item} className="bg-print px-3 py-2 text-paper">
                      {dietLabel(item)}
                    </li>
                  ))}
                  {data.diet_contains.map((item) => (
                    <li
                      key={item}
                      className="px-3 py-2 text-stamp shadow-[inset_0_0_0_2px_var(--color-stamp)]"
                    >
                      {containsLabel(item)}
                    </li>
                  ))}
                </ul>
                {data.diet.includes('halal') && !data.diet.includes('pescatarian') && (
                  <p className="mt-4 text-small font-semibold">{HALAL_MEAT_NOTE}</p>
                )}
                {data.diet.includes('halal') && cheese && (
                  <p className="mt-4 text-small font-semibold">{HALAL_RENNET_NOTE}</p>
                )}
                <p className="mt-4 text-small text-print-soft">{ESTIMATE_NOTE}</p>
              </section>
            )}

            <section
              aria-labelledby="nutrition-heading"
              className="paper rotate-[0.5deg] px-6 py-7 md:px-8"
            >
              <h2 id="nutrition-heading" className="h-title">
                Nutrition
              </h2>
              {data.nutrition ? (
                <>
                  <div className="mt-4">
                    <NutritionFacts
                      nutrition={data.nutrition}
                      servings={data.servings}
                    />
                  </div>
                  <p className="mt-5 text-small text-print-soft">
                    {data.servings
                      ? 'Per serving and for the whole recipe. '
                      : 'For the whole recipe. The recipe doesn’t say how many it serves, so there is no per-serving figure. '}
                    {nutritionNote}
                  </p>

                  {nutritionPrimary && (
                    <p className="mt-3 text-small">
                      <span className="marked font-semibold">
                        {nutritionPrimary.label}.
                      </span>{' '}
                      {nutritionPrimary.code === 'partial'
                        ? `Only ${data.nutrition.lines_used} of ${data.nutrition.lines_total} ingredients could be measured.`
                        : nutritionPrimary.detail}
                    </p>
                  )}

                  {nutritionNotes.length > 0 && (
                    <EstimateNotes notes={nutritionNotes} />
                  )}
                </>
              ) : (
                <>
                  <p className="mt-4 border-t-[6px] border-print pt-4 font-print text-small font-bold uppercase">
                    kcal not measured
                  </p>
                  <p className="mt-2 text-small text-print-soft">
                    This recipe doesn’t have enough measured ingredients for a
                    reliable nutrition estimate. Cooker won’t invent a figure.
                  </p>
                </>
              )}
              {fries && (
                <p className="mt-3 text-small">
                  <span className="marked font-semibold">Frying oil.</span>{' '}
                  {FRYING_NOTE}
                </p>
              )}
            </section>
          </aside>

          <div className="min-w-0 space-y-14 lg:col-span-7">
            <section
              aria-labelledby="method-heading"
              className="paper torn px-6 pt-8 [--torn-pad:2.5rem] md:px-10 md:pt-10"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b-2 border-dashed border-print pb-4">
                <h2 id="method-heading" className="h-head text-[clamp(2.25rem,1.6rem+2vw,3.25rem)]">
                  Method
                </h2>
                <p className="dots text-[0.9375rem]">
                  {steps.length} {steps.length === 1 ? 'step' : 'steps'}
                </p>
              </div>

              <ol className="mt-7 space-y-6">
                {steps.map((step, index) => (
                  <li key={index} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3">
                    <span
                      aria-hidden="true"
                      className="font-serif text-[1.75rem] font-semibold leading-none tabular-nums text-print/70"
                    >
                      {index + 1}
                    </span>
                    <p className="max-w-[62ch] text-body">
                      <span className="sr-only">Step {index + 1}. </span>
                      {step}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            {hasSource && (
              <SourceDocket
                attribution={attribution}
                collection={data.collection}
                license={data.license}
                sourceUrl={data.source_url}
              />
            )}

            <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-4">
              {taxonomy.length > 0 && (
                <p className="max-w-xl text-small text-cream-soft">
                  {taxonomy.join(' · ')}
                </p>
              )}
              <Link to="/recipes" className="text-link inline-flex min-h-11 items-center text-small">
                All recipes
              </Link>
            </div>
          </div>
        </div>
      </section>
    </article>
  )
}

type Line = Awaited<ReturnType<typeof getRecipeBySlug>>['ingredients'][number]

function IngredientsTicket({
  ingredients,
  pantryActive,
  pantryTerms,
  missing,
  incomplete,
  servingLine,
}: {
  ingredients: Line[]
  pantryActive: boolean
  pantryTerms: string[]
  missing: Line[]
  incomplete: string
  servingLine: string
}) {
  return (
    <section
      aria-labelledby="ingredients-heading"
      className="paper torn clip -rotate-[0.6deg] px-6 pt-9 font-print text-[0.875rem] leading-normal [--torn-pad:1.75rem] md:px-8"
    >
      <div className="dots flex justify-between gap-3 border-b-2 border-dashed border-print pb-2.5 text-[0.9375rem]">
        <h2 id="ingredients-heading">Ingredients</h2>
        <span>{ingredients.length}</span>
      </div>

      {incomplete && (
        <p className="mt-5 border-l-4 border-stamp pl-3 font-sans text-small font-semibold text-print">
          {incomplete} Read the method before you shop, and don’t rely on this
          list for allergies.
        </p>
      )}

      {pantryActive && (
        <div className="mt-5 border-b-2 border-dashed border-print pb-5">
          {missing.length === 0 ? (
            <span className="stamp rotate-[-6deg] border-[4px] px-3 font-serif text-[1.75rem] font-semibold normal-case tracking-normal text-stamp">
              Ready to cook
            </span>
          ) : (
            <p className="flex items-baseline gap-2.5">
              <span className="font-serif text-[2.75rem] font-semibold leading-[0.8] tabular-nums">
                {missing.length}
              </span>
              <span className="font-bold uppercase">
                to buy · {ingredients.length - missing.length} of{' '}
                {ingredients.length} in your kitchen
              </span>
            </p>
          )}
        </div>
      )}

      <ul className="mt-3">
        {ingredients.map((item) => {
          const need =
            pantryActive &&
            !pantryTerms.some((term) => haveLine(term, item))
          return (
            <li
              key={item.id}
              className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[6.5rem_minmax(0,1fr)] border-b border-dashed border-rule py-2 last:border-b-0"
            >
              <span className="tabular-nums text-print-soft">
                <span className="block">{item.quantity_text || '—'}</span>
                {item.grams != null && (
                  <span className="block text-[0.75rem]" title={item.grams_detail || undefined}>
                    {formatWeight(item.grams)}
                  </span>
                )}
              </span>
              <span className="flex min-w-0 items-start gap-2">
                {pantryActive && (
                  <>
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="mt-[4px] shrink-0">
                      {need ? (
                        <rect x="2.5" y="2.5" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" />
                      ) : (
                        <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      )}
                    </svg>
                    <span className="sr-only">{need ? 'Need: ' : 'Have: '}</span>
                  </>
                )}
                <span className={need ? 'font-bold' : ''}>
                  {need ? (
                    <span className="marked">{item.display_name}</span>
                  ) : (
                    item.display_name
                  )}
                </span>
              </span>
            </li>
          )
        })}
      </ul>

      {servingLine && (
        <p className="mt-4 border-t-2 border-dashed border-print pt-3 font-bold uppercase">
          {servingLine}
        </p>
      )}
    </section>
  )
}

function EstimateNotes({ notes }: { notes: ReturnType<typeof nutritionWarnings> }) {
  return (
    <details className="group mt-5 border-t-2 border-dashed border-print pt-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-print text-[0.8125rem] font-bold uppercase [&::-webkit-details-marker]:hidden">
        <span>
          How this estimate was built
          {notes.length > 1 ? ` (${notes.length} notes)` : ''}
        </span>
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          className="transition-transform group-open:rotate-45"
        >
          <path d="M2 7h10M7 2v10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </summary>
      <ul className="mt-2 space-y-3">
        {notes.map((flag) => (
          <li key={flag.code} className="text-small text-print-soft">
            <span className="font-semibold text-print">{flag.label}.</span>{' '}
            {flag.detail}
          </li>
        ))}
      </ul>
    </details>
  )
}

function SourceDocket({
  attribution,
  collection,
  license,
  sourceUrl,
}: {
  attribution: string
  collection: string
  license: string
  sourceUrl: string
}) {
  return (
    <section
      aria-labelledby="source-heading"
      className="paper clip -rotate-[0.8deg] px-6 pb-8 pt-9 font-print text-[0.875rem] md:px-8"
    >
      <h2 id="source-heading" className="h-title">
        Source
      </h2>
      <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t-2 border-dashed border-print pt-4">
        {attribution && (
          <>
            <dt className="font-bold uppercase">From</dt>
            <dd>{attribution}</dd>
          </>
        )}
        {collection && (
          <>
            <dt className="font-bold uppercase">Collection</dt>
            <dd>{taxonomyLabel(collection)}</dd>
          </>
        )}
        {license && (
          <>
            <dt className="font-bold uppercase">Licence</dt>
            <dd>{licenseLabel(license)}</dd>
          </>
        )}
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1">
        {sourceUrl && (
          <a href={sourceUrl} target="_blank" rel="noreferrer" className="print-link">
            Read the original source →
          </a>
        )}
      </div>
    </section>
  )
}
