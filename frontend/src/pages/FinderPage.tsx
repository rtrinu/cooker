import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getFinder, type FinderMode } from '../api/client'
import { Button } from '../components/Button'
import { EmptyState, ErrorState, LoadingRows } from '../components/DataState'
import FinderResultCard from '../components/FinderResultCard'
import PageHero from '../components/PageHero'
import Pagination from '../components/Pagination'
import PantryForm from '../components/PantryForm'
import { usePageTitle } from '../lib/usePageTitle'

const PAGE_SIZE = 10

const TABS: { mode: FinderMode; label: string }[] = [
  { mode: 'any', label: 'Any of my ingredients' },
  { mode: 'all', label: 'All of my ingredients' },
]

export default function FinderPage() {
  usePageTitle('Finder')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const ingredients = params.get('ingredients') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const mode: FinderMode = params.get('mode') === 'all' ? 'all' : 'any'

  const results = useQuery({
    queryKey: ['finder', { ingredients, mode, page }],
    queryFn: () => getFinder({ ingredients, mode, page, pageSize: PAGE_SIZE }),
    enabled: Boolean(ingredients.trim()),
    placeholderData: (previous) => previous,
  })

  // A tab is its own list, so switching starts again at its first page.
  function showMode(nextMode: FinderMode) {
    const next = new URLSearchParams(params)
    if (nextMode === 'all') {
      next.set('mode', 'all')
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
              onSubmit={(value) =>
                navigate(
                  value
                    ? `/finder?ingredients=${encodeURIComponent(value)}`
                    : '/finder',
                )
              }
            />
            <Button
              type="button"
              className="mt-4 w-full sm:w-auto"
              onClick={() =>
                navigate('/finder?ingredients=eggs%2C%20flour%2C%20butter')
              }
            >
              Try eggs, flour, butter
            </Button>
          </PageHero>
        </div>
      </section>

      <section className="bg-field section-sm">
        <div className="shell">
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
              <div
                role="tablist"
                aria-label="Which recipes to show"
                className="mb-8 flex flex-wrap gap-2"
              >
                {TABS.map((tab) => {
                  const selected = tab.mode === mode
                  const count =
                    tab.mode === 'all'
                      ? results.data.all_count
                      : results.data.any_count
                  return (
                    <button
                      key={tab.mode}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => showMode(tab.mode)}
                      className={`min-h-11 px-4 py-2 text-small transition-colors ${
                        selected
                          ? 'bg-ink text-field'
                          : 'text-ink ring-1 ring-ink/30 hover:bg-ink/10'
                      }`}
                    >
                      {tab.label} ({count})
                    </button>
                  )
                })}
              </div>

              <div>
                <h2 className="font-display text-head">
                  {results.data.count}{' '}
                  {results.data.count === 1 ? 'recipe' : 'recipes'} found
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

              {results.data.items.length === 0 && mode === 'all' ? (
                <div className="mt-8">
                  <EmptyState title="No recipe uses all of them.">
                    No recipe uses every ingredient you entered.{' '}
                    <button
                      type="button"
                      className="underline underline-offset-4"
                      onClick={() => showMode('any')}
                    >
                      Show recipes using any of them
                    </button>
                    .
                  </EmptyState>
                </div>
              ) : results.data.items.length === 0 ? (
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
