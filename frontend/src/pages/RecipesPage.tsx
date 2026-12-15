import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getRecipes, getStats, type NutritionLimits } from '../api/client'
import { EmptyState, ErrorState, LoadingRows } from '../components/DataState'
import PageHero from '../components/PageHero'
import Pagination from '../components/Pagination'
import RangeSlider, { type RangeValue } from '../components/RangeSlider'
import RecipeListItem from '../components/RecipeListItem'
import SearchForm from '../components/SearchForm'
import { useSearchFeedback } from '../lib/searchFeedback'
import { taxonomyLabel } from '../lib/labels'
import { DIETS, ESTIMATE_NOTE, parseDiets, toggleDiet } from '../lib/diet'
import { usePageTitle } from '../lib/usePageTitle'

const PAGE_SIZE = 20

type Bounds = {
  min: number
  max: number
  step: number
}

const KCAL = { min: 0, max: 1200, step: 25 }
const PROTEIN = { min: 0, max: 100, step: 1 }

function readNumber(params: URLSearchParams, key: string, fallback: number) {
  const raw = params.get(key)
  if (raw === null || raw.trim() === '') {
    return fallback
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

function readRange(
  params: URLSearchParams,
  lowKey: string,
  highKey: string,
  bounds: Bounds,
): RangeValue {
  const low = readNumber(params, lowKey, bounds.min)
  const high = readNumber(params, highKey, bounds.max)
  const clampedHigh = Math.min(
    Math.max(high, bounds.min + bounds.step),
    bounds.max,
  )
  const clampedLow = Math.min(
    Math.max(low, bounds.min),
    clampedHigh - bounds.step,
  )
  return [clampedLow, clampedHigh]
}

function writeRange(
  params: URLSearchParams,
  lowKey: string,
  highKey: string,
  [low, high]: RangeValue,
  bounds: Bounds,
) {
  if (low > bounds.min) {
    params.set(lowKey, String(low))
  } else {
    params.delete(lowKey)
  }
  if (high < bounds.max) {
    params.set(highKey, String(high))
  } else {
    params.delete(highKey)
  }
}

export default function RecipesPage() {
  usePageTitle('Recipes')
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const cuisine = params.get('cuisine') ?? ''
  const diets = parseDiets(params.get('diet'))
  const diet = diets.join(',')
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const [kcalRange, setKcalRange] = useState<RangeValue>(() =>
    readRange(params, 'kcal_min', 'kcal_max', KCAL),
  )
  const [proteinRange, setProteinRange] = useState<RangeValue>(() =>
    readRange(params, 'protein_min', 'protein_max', PROTEIN),
  )

  // Keep the sliders in sync when the URL changes from elsewhere, such as the
  // browser back button or Clear filters.
  const rangeSignature = [
    params.get('kcal_min'),
    params.get('kcal_max'),
    params.get('protein_min'),
    params.get('protein_max'),
  ].join('|')
  const [syncedSignature, setSyncedSignature] = useState(rangeSignature)
  if (rangeSignature !== syncedSignature) {
    setSyncedSignature(rangeSignature)
    setKcalRange(readRange(params, 'kcal_min', 'kcal_max', KCAL))
    setProteinRange(readRange(params, 'protein_min', 'protein_max', PROTEIN))
  }

  const [kcalMin, kcalMax] = readRange(params, 'kcal_min', 'kcal_max', KCAL)
  const [proteinMin, proteinMax] = readRange(
    params,
    'protein_min',
    'protein_max',
    PROTEIN,
  )

  // Only limits the user moved off the slider ends count as filters.
  const limits: NutritionLimits = {
    kcalMin: kcalMin > KCAL.min ? kcalMin : undefined,
    kcalMax: kcalMax < KCAL.max ? kcalMax : undefined,
    proteinMin: proteinMin > PROTEIN.min ? proteinMin : undefined,
    proteinMax: proteinMax < PROTEIN.max ? proteinMax : undefined,
  }

  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })
  const recipes = useQuery({
    queryKey: [
      'recipes',
      {
        q,
        category,
        cuisine,
        diet,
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

  // Push slider movements into the URL after a short pause so dragging does
  // not fire a request on every step.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(params)
      writeRange(next, 'kcal_min', 'kcal_max', kcalRange, KCAL)
      writeRange(next, 'protein_min', 'protein_max', proteinRange, PROTEIN)
      if (next.toString() !== params.toString()) {
        next.delete('page')
        setParams(next, { replace: true })
      }
    }, 300)

    return () => window.clearTimeout(timeout)
  }, [kcalRange, proteinRange, params, setParams])

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    // Preserve a slider move that has not reached the URL yet.
    writeRange(next, 'kcal_min', 'kcal_max', kcalRange, KCAL)
    writeRange(next, 'protein_min', 'protein_max', proteinRange, PROTEIN)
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
    setKcalRange([KCAL.min, KCAL.max])
    setProteinRange([PROTEIN.min, PROTEIN.max])
    setParams(new URLSearchParams())
  }

  const hasNutritionFilters =
    kcalRange[0] > KCAL.min ||
    kcalRange[1] < KCAL.max ||
    proteinRange[0] > PROTEIN.min ||
    proteinRange[1] < PROTEIN.max
  const hasFilters =
    Boolean(q || category || cuisine || diet) || hasNutritionFilters
  const total = recipes.data?.count

  return (
    <>
      <section>
        <div className="shell pb-12 pt-6 md:pb-16">
          <PageHero
            crumb="Recipes"
            title="Recipes"
            intro="Search every recipe by name, then narrow the list by category, cuisine, diet, calories and protein. Open one to see its ingredients, method, nutrition and original source."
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
                  {stats.data?.categories.map((item) => (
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
                  {stats.data?.cuisines.map((item) => (
                    <option key={item.cuisine} value={item.cuisine}>
                      {taxonomyLabel(item.cuisine)} ({item.count})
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
              <p className="mt-4 text-small text-print-soft">{ESTIMATE_NOTE}</p>
            </fieldset>

            <div className="mt-7 border-t-2 print-rule border-dashed pt-5">
              <p className="dots text-[0.9375rem]">Nutrition per serving</p>
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
                <RangeSlider
                  label="Calories"
                  min={KCAL.min}
                  max={KCAL.max}
                  step={KCAL.step}
                  unit="kcal"
                  value={kcalRange}
                  onChange={setKcalRange}
                />
                <RangeSlider
                  label="Protein"
                  min={PROTEIN.min}
                  max={PROTEIN.max}
                  step={PROTEIN.step}
                  unit="g"
                  value={proteinRange}
                  onChange={setProteinRange}
                />
              </div>
              <p className="mt-4 text-small text-print-soft">
                Narrowing a range only includes recipes that have nutrition data.
              </p>
            </div>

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
            <div className="mb-4 flex justify-end">
              <span aria-live="polite" className="meta-chip">
                {total ?? '—'} {hasFilters ? 'matching recipes' : 'recipes to cook'}
              </span>
            </div>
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
              <ul className="paper torn pt-2 [--torn-pad:0.5rem]">
                {recipes.data.items.map((recipe) => (
                  <li
                    key={recipe.id}
                    className="min-w-0 border-b-2 print-rule border-dashed border-print/25 last:border-b-0"
                  >
                    <RecipeListItem
                      recipe={recipe}
                      limits={recipes.data.limits}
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
