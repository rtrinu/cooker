import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getFinder, type FinderMode } from '../api/client'
import { Button, type ButtonStatus } from '../components/Button'
import { EmptyState, ErrorState, LoadingRows } from '../components/DataState'
import FinderResultCard from '../components/FinderResultCard'
import PageHero from '../components/PageHero'
import Pagination from '../components/Pagination'
import PantryForm from '../components/PantryForm'
import { useSearchFeedback } from '../lib/searchFeedback'
import { usePageTitle } from '../lib/usePageTitle'

const PAGE_SIZE = 10

const TABS: { mode: FinderMode; label: string }[] = [
  { mode: 'any', label: 'Any of my ingredients' },
  { mode: 'most', label: 'Most of my ingredients' },
]

const EXAMPLE = 'eggs, flour, butter'

type Origin = 'form' | 'example'

function finderSearch(value: string) {
  return new URLSearchParams({ ingredients: value }).toString()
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
      className="mb-8 flex flex-wrap gap-2"
    >
      {TABS.map((tab) => {
        const selected = tab.mode === mode
        return (
          <button
            key={tab.mode}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(tab.mode)}
            className={`min-h-11 px-4 py-2 text-small transition-colors ${
              selected
                ? 'bg-ink text-field'
                : 'text-ink ring-1 ring-ink/30 hover:bg-ink/10'
            }`}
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
    track(finderSearch(value))
    navigate(`/finder?${finderSearch(value)}`)
  }

  return { status, statuses, resultsRef, search }
}

export default function FinderPage() {
  usePageTitle('Finder')
  const [params, setParams] = useSearchParams()
  const ingredients = params.get('ingredients') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const mode: FinderMode = params.get('mode') === 'most' ? 'most' : 'any'

  const results = useQuery({
    queryKey: ['finder', { ingredients, mode, page }],
    queryFn: () => getFinder({ ingredients, mode, page, pageSize: PAGE_SIZE }),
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

  return (
    <>
      <section className="bg-heat">
        <div className="shell pb-12 pt-8 md:pb-16 md:pt-10">
          <PageHero
            crumb="Finder"
            title="What can you make?"
            intro="Rank recipes by the ingredients you already have. The list shows what each recipe still needs, and every card carries its calories, protein, fat and fibre."
          >
            <PantryForm
              key={ingredients}
              initialValue={ingredients}
              compact
              id="finder-pantry"
              status={statuses.form}
              onSubmit={(value) => search(value, 'form')}
            />
            <Button
              type="button"
              className="mt-4 w-full sm:w-auto"
              status={statuses.example}
              onClick={() => search(EXAMPLE, 'example')}
            >
              Try {EXAMPLE}
            </Button>
          </PageHero>
        </div>
      </section>

      <section ref={resultsRef} className="bg-field section-sm">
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

          {results.data && ingredients.trim() && (
            <>
              <FinderTabs mode={mode} onChange={showMode} />

              <div>
                <h2 className="font-display text-head">
                  {foundLabel(results.data.count)}
                </h2>
                <p className="mt-2 max-w-2xl text-body text-muted-field">
                  Using {results.data.ingredients.join(', ')}.
                </p>
              </div>

              {results.data.unmatched.length > 0 && (
                <div className="mt-6 bg-ink px-5 py-4 text-small text-field/80">
                  No recipe uses: {results.data.unmatched.join(', ')}. Try a
                  broader ingredient or remove it.
                </div>
              )}

              {results.data.items.length === 0 ? (
                <div className="mt-8">
                  <EmptyState title="Nothing matched yet.">
                    Try one ingredient at a time, or a broader word such as
                    eggs, flour or milk.
                  </EmptyState>
                </div>
              ) : (
                <ul className="mt-8 space-y-1">
                  {results.data.items.map((hit) => (
                    <li key={hit.recipe.id} className="min-w-0">
                      <FinderResultCard hit={hit} pantry={ingredients} />
                    </li>
                  ))}
                </ul>
              )}

              <Pagination
                page={page}
                count={results.data.count}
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
