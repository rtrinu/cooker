import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { getRecipes, getStats, type NutritionLimits } from '../api/client'
import { EmptyState, ErrorState, LoadingRows } from '../components/DataState'
import PageHero from '../components/PageHero'
import TickingNumber from '../components/TickingNumber'
import Pagination from '../components/Pagination'
import NutritionRanges from '../components/NutritionRanges'
import RecipeListItem from '../components/RecipeListItem'
import SearchForm from '../components/SearchForm'
import { useSearchFeedback } from '../lib/searchFeedback'
import { byLabel, taxonomyLabel } from '../lib/labels'
import { ALLERGENS, parseAllergens, toggleAllergen } from '../lib/allergens'
import { DIETS, parseDiets, toggleDiet } from '../lib/diet'
import { parseMaxMins, READY_IN } from '../lib/time'
import { usePageTitle } from '../lib/usePageTitle'
import { nutritionFilterCount, nutritionLimits, readBasis } from '../lib/nutritionBasis'

const PAGE_SIZE = 10


export default function RecipesPage() {
  usePageTitle('Recipes')
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const cuisine = params.get('cuisine') ?? ''
  const diets = parseDiets(params.get('diet'))
  const diet = diets.join(',')
  const freeFromList = parseAllergens(params.get('free_from'))
  const freeFrom = freeFromList.join(',')
  const maxMins = parseMaxMins(params.get('max_mins'))
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  // On the whole recipe or per 100 g: per serving could judge almost no
  // recipe, since few say how many they serve.
  const limits: NutritionLimits = nutritionLimits(params)
  const { basis, kcalMin, kcalMax, proteinMin, proteinMax } = limits

  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })
  const recipes = useQuery({
    queryKey: [
      'recipes',
      {
        q,
        category,
        cuisine,
        diet,
        freeFrom,
        maxMins,
        basis,
        kcalMin,
        kcalMax,
        proteinMin,
        proteinMax,
        page,
      },
    ],
    // The limits travel with the page they produced: while the next page
    // loads, the previous one stays on screen and its flags must still be
    // worded against the limits that matched it.
    queryFn: async () => ({
      ...(await getRecipes({
        q,
        category,
        cuisine,
        diet,
        freeFrom,
        maxMins,
        ...limits,
        page,
        pageSize: PAGE_SIZE,
      })),
      limits,
    }),
    placeholderData: (previous) => previous,
  })
  const { status, resultsRef, track } = useSearchFeedback<HTMLDivElement>({
    key: params.toString(),
    isFetching: recipes.isFetching,
    isError: recipes.isError,
  })

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    if (key !== 'page') {
      next.delete('page')
    }
    setParams(next)
    return next.toString()
  }

  function clearFilters() {
    setParams(new URLSearchParams())
  }

  const hasNutritionFilters = nutritionFilterCount(params) > 0
  const hasFilters =
    Boolean(q || category || cuisine || diet || freeFrom || maxMins) || hasNutritionFilters
  const total = recipes.data?.count

  return (
    <>
      <section>
        <div className="shell pb-12 pt-6 md:pb-16">
          <PageHero
            crumb="Recipes"
            title="Recipes"
            aside={
              <p className="hero-rise ml-auto pb-[0.3em] text-right text-cream-soft">
                <span aria-live="polite" className="sr-only">
                  {total === undefined ? '' : `${total} ${hasFilters ? 'matching recipes' : 'recipes to cook'}`}
                </span>
                <TickingNumber
                  aria-hidden
                  value={total ?? 0}
                  className="block font-serif text-[clamp(2.75rem,1.6rem+4.5vw,5.5rem)] font-semibold leading-none tracking-[-0.02em] tabular-nums text-heat [text-shadow:0_0_22px_rgb(255_122_31/0.4)]"
                />
                <span aria-hidden="true" className="dots mt-1 block text-[0.9375rem]">
                  {hasFilters ? 'matching recipes' : 'recipes to cook'}
                </span>
              </p>
            }
          />
        </div>
      </section>

      <section className="pb-[clamp(4.5rem,9vw,8rem)]">
        <div className="shell grid items-start gap-10 lg:grid-cols-12 lg:gap-8">
          <aside
            aria-label="Filters"
            className="paper torn px-6 pt-7 [--torn-pad:1.75rem] lg:sticky lg:top-6 lg:col-span-4 md:px-7"
          >
            <p className="dots border-b-2 print-rule border-dashed pb-2.5 text-[0.9375rem]">
              Find a recipe
            </p>
            <div className="mt-5">
              <SearchForm
                key={q}
                initialValue={q}
                onSubmit={(value) => track(updateParam('q', value))}
                status={status}
                label="Search recipes"
                placeholder="Search by recipe name"
              />
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
              <div>
                <label htmlFor="category" className="pad-label">
                  Category
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(event) => updateParam('category', event.target.value)}
                  className="pad-field mt-2 text-body"
                >
                  <option value="">Every category</option>
                  {byLabel(stats.data?.categories ?? [], (item) => item.category).map((item) => (
                    <option key={item.category} value={item.category}>
                      {taxonomyLabel(item.category)} ({item.count})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cuisine" className="pad-label">
                  Cuisine
                </label>
                <select
                  id="cuisine"
                  value={cuisine}
                  onChange={(event) => updateParam('cuisine', event.target.value)}
                  className="pad-field mt-2 text-body"
                >
                  <option value="">Every cuisine</option>
                  {byLabel(stats.data?.cuisines ?? [], (item) => item.cuisine).map((item) => (
                    <option key={item.cuisine} value={item.cuisine}>
                      {taxonomyLabel(item.cuisine)} ({item.count})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="max-mins" className="pad-label">
                  Ready in
                </label>
                <select
                  id="max-mins"
                  value={maxMins ?? ''}
                  onChange={(event) => updateParam('max_mins', event.target.value)}
                  className="pad-field mt-2 text-body"
                >
                  <option value="">Any time</option>
                  {READY_IN.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label} or less
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <fieldset className="mt-7 border-t-2 print-rule border-dashed pt-5">
              <legend className="dots float-left w-full text-[0.9375rem]">
                Diet
              </legend>
              <div className="clear-left flex flex-wrap gap-2 pt-4">
                {DIETS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={diets.includes(item.value)}
                    onClick={() =>
                      updateParam('diet', toggleDiet(diets, item.value))
                    }
                    className="print-toggle"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <details
              open={freeFrom ? true : undefined}
              className="group mt-7 border-t-2 print-rule border-dashed pt-3"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
                <span className="dots text-[0.9375rem]">
                  Free from{freeFromList.length > 0 ? ` (${freeFromList.length})` : ''}
                </span>
                <span
                  aria-hidden="true"
                  className="font-sans text-lead leading-none transition-transform group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>
              <div className="flex flex-wrap gap-2 pt-3">
                {ALLERGENS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={freeFromList.includes(item.value)}
                    onClick={() =>
                      updateParam('free_from', toggleAllergen(freeFromList, item.value))
                    }
                    className="print-toggle"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-small text-print-soft">
                Leaves out recipes whose ingredients name the allergen, and
                recipes whose ingredient list looks incomplete. Check labels.
              </p>
            </details>

            <details
              open={hasNutritionFilters || undefined}
              className="group mt-7 border-t-2 print-rule border-dashed pt-3"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
                <span className="dots text-[0.9375rem]">Nutrition</span>
                <span
                  aria-hidden="true"
                  className="font-sans text-lead leading-none transition-transform group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>
              <div className="pb-2 pt-2">
                <NutritionRanges params={params} setParams={setParams} heading={false} />
              </div>
            </details>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="print-link mt-3"
              >
                Clear filters
              </button>
            )}
          </aside>

          <div ref={resultsRef} className="min-w-0 lg:col-span-8">
            {recipes.isPending && <LoadingRows label="Loading recipes" rows={6} />}
            {recipes.isError && (
              <ErrorState
                message={(recipes.error as Error).message}
                onRetry={() => recipes.refetch()}
              />
            )}
            {recipes.data && recipes.data.items.length === 0 && (
              <EmptyState>
                No recipes match this search. Try a shorter phrase, widen the
                nutrition range, or clear the filters.
              </EmptyState>
            )}
            {recipes.data && recipes.data.items.length > 0 && (
              <ul className="paper torn @container pt-2 [--torn-pad:0.5rem]">
                {recipes.data.items.map((recipe) => (
                  <li
                    key={recipe.id}
                    className="min-w-0 border-b-2 print-rule border-dashed border-print/25 last:border-b-0"
                  >
                    <RecipeListItem
                      recipe={recipe}
                      limits={recipes.data.limits}
                      basis={readBasis(params)}
                    />
                  </li>
                ))}
              </ul>
            )}

            {recipes.data && (
              <Pagination
                page={page}
                count={recipes.data.count}
                pageSize={PAGE_SIZE}
                onPageChange={(nextPage) => updateParam('page', String(nextPage))}
              />
            )}
          </div>
        </div>
      </section>
    </>
  )
}
