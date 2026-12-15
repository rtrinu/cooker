import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getFinder, type FinderMode } from '../api/client'
import { Button, type ButtonStatus } from '../components/Button'
import { EmptyState, ErrorState, LoadingRows } from '../components/DataState'
import FinderFilters from '../components/FinderFilters'
import FinderResultCard from '../components/FinderResultCard'
import PageHero from '../components/PageHero'
import Pagination from '../components/Pagination'
import PantryForm from '../components/PantryForm'
import { activeFilterCount, FILTER_KEYS, finderFilters } from '../lib/finderFilters'
import { useSearchFeedback } from '../lib/searchFeedback'
import { usePageTitle } from '../lib/usePageTitle'

const PAGE_SIZE = 10

const TABS: { mode: FinderMode; label: string }[] = [
  { mode: 'any', label: 'Any of my ingredients' },
  { mode: 'most', label: 'Most of my ingredients' },
]

const EXAMPLE = 'eggs, flour, butter'

type Origin = 'form' | 'example'

// A new pantry keeps the filters that are set.
function finderSearch(value: string, current?: URLSearchParams) {
  const next = new URLSearchParams({ ingredients: value })
  for (const key of FILTER_KEYS) {
    const kept = current?.get(key)
    if (kept) {
      next.set(key, kept)
    }
  }
  return next.toString()
}

function foundLabel(count: number) {
  return `${count} ${count === 1 ? 'recipe' : 'recipes'} found`
}

// A search started on the home page arrives with this state and gets the
// same scroll to the results as one started here.
function homeSearchTarget(state: unknown, params: URLSearchParams) {
  const fromSearch =
    (state as { scrollToResults?: boolean } | null)?.scrollToResults === true
  return fromSearch && params.get('ingredients')?.trim()
    ? params.toString()
    : null
}

// Announces the result count once a search settles, for screen readers. It
// always renders so the live region exists before its text changes.
function FoundStatus({
  settled,
  data,
}: {
  settled: boolean
  data?: { count: number }
}) {
  return (
    <p role="status" className="sr-only">
      {settled && data ? foundLabel(data.count) : ''}
    </p>
  )
}

function FinderTabs({
  mode,
  onChange,
}: {
  mode: FinderMode
  onChange: (mode: FinderMode) => void
}) {
  return (
    <div
      role="group"
      aria-label="Which recipes to show"
      className="flex flex-wrap gap-3"
    >
      {TABS.map((tab) => {
        return (
          <button
            key={tab.mode}
            type="button"
            aria-pressed={tab.mode === mode}
            onClick={() => onChange(tab.mode)}
            className="ptab"
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

// Runs a finder search from either button and tracks its progress, so only
// the button that started it shows loading and success.
function useFinderSearch(
  params: URLSearchParams,
  query: { isFetching: boolean; isError: boolean },
) {
  const navigate = useNavigate()
  const location = useLocation()
  const homeTarget = homeSearchTarget(location.state, params)
  const { status, resultsRef, track } = useSearchFeedback(
    { key: params.toString(), ...query },
    homeTarget,
  )
  // The state is a one-shot: clear it from this history entry so Back and
  // reload return here without replaying the search feedback.
  useEffect(() => {
    if (homeTarget) {
      navigate({ search: location.search }, { replace: true, state: null })
    }
  }, [homeTarget, location.search, navigate])
  const [origin, setOrigin] = useState<Origin>('form')
  const statuses: Record<Origin, ButtonStatus> = {
    form: 'idle',
    example: 'idle',
    [origin]: status,
  }

  function search(value: string, from: Origin) {
    if (!value) {
      navigate('/finder')
      return
    }
    setOrigin(from)
    track(finderSearch(value, params))
    navigate(`/finder?${finderSearch(value, params)}`)
  }

  return { status, statuses, resultsRef, search }
}

export default function FinderPage() {
  usePageTitle('Finder')
  const [params, setParams] = useSearchParams()
  const ingredients = params.get('ingredients') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const mode: FinderMode = params.get('mode') === 'most' ? 'most' : 'any'

  const filters = finderFilters(params)
  const filtered = activeFilterCount(params) > 0

  const results = useQuery({
    queryKey: ['finder', { ingredients, mode, page, ...filters }],
    queryFn: () =>
      getFinder({ ingredients, mode, page, pageSize: PAGE_SIZE, ...filters }),
    enabled: Boolean(ingredients.trim()),
    placeholderData: (previous) => previous,
  })

  const { status, statuses, resultsRef, search } = useFinderSearch(params, {
    isFetching: results.isFetching,
    isError: results.isError,
  })

  // A tab is its own order, so switching starts again at its first page.
  function showMode(nextMode: FinderMode) {
    const next = new URLSearchParams(params)
    if (nextMode === 'most') {
      next.set('mode', 'most')
    } else {
      next.delete('mode')
    }
    next.delete('page')
    setParams(next)
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(nextPage))
    setParams(next)
  }

  const data = ingredients.trim() ? results.data : undefined
  const firstRank = (page - 1) * PAGE_SIZE + 1

  return (
    <>
      <section>
        <div className="shell pb-14 pt-6 md:pb-20">
          <PageHero
            crumb="Finder"
            title="What can you make?"
            intro="Rank recipes by the ingredients you already have. The list shows what each recipe still needs, and every card carries its calories, protein, fat and fibre."
          />
          <div className="mt-10 max-w-4xl">
            <PantryForm
              key={ingredients}
              initialValue={ingredients}
              compact
              id="finder-pantry"
              status={statuses.form}
              onSubmit={(value) => search(value, 'form')}
              actions={
                <Button
                  type="button"
                  tone="quiet"
                  status={statuses.example}
                  onClick={() => search(EXAMPLE, 'example')}
                >
                  Try {EXAMPLE}
                </Button>
              }
            />
            <FinderFilters params={params} setParams={setParams} />
          </div>
        </div>
      </section>

      <section
        ref={resultsRef}
        aria-label="Results"
        className="section-sm border-t hairline scroll-mt-6"
      >
        <div className="shell">
          <FoundStatus settled={status === 'success'} data={results.data} />
          {!ingredients.trim() && (
            <EmptyState title="Add what you have.">
              Type one or more ingredients above, or browse the list to pick
              them. The finder works with what you already have.
            </EmptyState>
          )}

          {ingredients.trim() && results.isPending && (
            <LoadingRows label="Finding recipes" rows={5} />
          )}

          {ingredients.trim() && results.isError && (
            <ErrorState
              message={(results.error as Error).message}
              onRetry={() => results.refetch()}
            />
          )}

          {data && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
                <div>
                  <h2 className="h-head text-cream">{foundLabel(data.count)}</h2>
                  <p className="mt-3 max-w-2xl text-body text-cream-soft">
                    Using {data.ingredients.join(', ')}
                    {filtered ? ', within your filters' : ''}.
                  </p>
                </div>
                <FinderTabs mode={mode} onChange={showMode} />
              </div>

              {data.unmatched.length > 0 && (
                <p className="hand mt-6 max-w-2xl -rotate-1 text-[1.5rem] text-heat">
                  No recipe uses: {data.unmatched.join(', ')}. Try a broader
                  ingredient or remove it.
                </p>
              )}

              {data.items.length === 0 ? (
                <div className="mt-10">
                  {filtered ? (
                    <EmptyState title="Nothing passes these filters.">
                      Loosen a filter, or add more ingredients you have.
                    </EmptyState>
                  ) : (
                    <EmptyState title="Nothing matched yet.">
                      Try one ingredient at a time, or a broader word such as
                      eggs, flour or milk.
                    </EmptyState>
                  )}
                </div>
              ) : (
                <div className="mt-12">
                  <div className="flex justify-end">
                    <span className="meta-chip">
                      Closest first · {firstRank}–
                      {firstRank + data.items.length - 1} of {data.count}
                    </span>
                  </div>
                  <ul
                    key={`${ingredients}|${mode}|${page}`}
                    className="mt-4 grid gap-x-7 gap-y-12 sm:grid-cols-2 xl:grid-cols-3"
                  >
                    {data.items.map((hit, index) => (
                      <li key={hit.recipe.id} className="on-rail min-w-0">
                        <div
                        className="swing-in h-full"
                        style={
                          {
                            '--i': index,
                            '--tilt': `${index % 2 ? 0.5 : -0.4}deg`,
                            '--swing-from': `${index % 2 ? 3 : -3}deg`,
                          } as CSSProperties
                        }
                      >
                        <FinderResultCard
                          hit={hit}
                          pantry={ingredients}
                          rank={firstRank + index}
                          basis={filters.basis}
                        />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Pagination
                page={page}
                count={data.count}
                pageSize={PAGE_SIZE}
                onPageChange={goToPage}
              />
            </>
          )}
        </div>
      </section>
    </>
  )
}
