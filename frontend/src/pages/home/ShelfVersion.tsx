import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getStats } from '../../api/client'
import PantryForm from '../../components/PantryForm'
import { pantryName } from '../../lib/pantry'
import LiveBar from './LiveBar'
import { plural, recipeHref } from './matches'
import { scaled, stagger } from './motion'
import RollingNumber from './RollingNumber'
import { STAPLES } from './staples'
import { useLiveMatches } from './useLiveMatches'
import { usePantryDraft } from './usePantryDraft'

// How much of the recipe the pantry covers, as a ring that fills.
function Ring({ value, label }: { value: number; label: string }) {
  const circumference = 2 * Math.PI * 18
  return (
    <span className="relative grid size-12 shrink-0 place-items-center">
      <svg
        viewBox="0 0 44 44"
        aria-hidden="true"
        className="absolute inset-0 size-12 -rotate-90"
      >
        <circle
          cx="22"
          cy="22"
          r="18"
          fill="none"
          strokeWidth="4"
          className="stroke-field/12"
        />
        <circle
          cx="22"
          cy="22"
          r="18"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value)}
          className="stroke-heat transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="text-[11px] font-semibold tabular-nums text-field">
        {label}
      </span>
    </span>
  )
}

// A dark pantry shelf: tap what you have and it lights up; the shelf below
// fills with what that opens.
export default function ShelfVersion() {
  const draft = usePantryDraft()
  const live = useLiveMatches(draft.pantry, 4)
  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })
  const indexTotal = stats.data?.recipes ?? 0
  const total = live.active ? (live.count ?? indexTotal) : indexTotal

  return (
    <>
      <LiveBar
        active={live.active}
        count={total}
        first={live.items[0]}
        onOpen={() => draft.submit(draft.pantry)}
      />
      <section className="on-ink bg-ink text-field">
        <div className="shell pb-16 pt-12 md:pb-24 md:pt-16">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <h1
              className="font-display leading-[0.86] lg:col-span-8"
              style={scaled('--text-poster')}
            >
              Light up <span className="text-heat">your shelf.</span>
            </h1>
            <div
              className="lg:col-span-4 lg:pb-3 lg:text-right"
              aria-live="polite"
            >
              <p
                className="font-display tabular-nums leading-[0.86] text-heat"
                style={scaled('--text-poster')}
              >
                <span
                  className={
                    live.pending
                      ? 'opacity-55 transition-opacity'
                      : 'transition-opacity'
                  }
                >
                  <RollingNumber value={total} />
                </span>
              </p>
              <p className="mt-2 text-small text-field/60">
                {live.active
                  ? `${plural(total, 'recipe uses', 'recipes use')} what you have`
                  : 'recipes on the shelf'}
              </p>
            </div>
          </div>

          <ul
            aria-label="Staples"
            className="mt-10 grid grid-cols-3 gap-2 sm:grid-cols-6 md:gap-3 lg:grid-cols-9"
          >
            {STAPLES.map((name) => {
              const on = draft.has(name)
              return (
                <li key={name}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => draft.toggle(name)}
                    className={`flex aspect-[2/1] w-full items-end sm:aspect-[3/2] rounded-2xl p-3 text-left font-display text-lead transition-[background-color,color,box-shadow] duration-300 md:p-4 ${
                      on
                        ? 'home-press bg-heat text-ink shadow-[0_0_14px_-4px_var(--color-heat)]'
                        : 'bg-field/[0.06] text-field/80 ring-1 ring-field/10 hover:bg-field/[0.11] hover:text-field'
                    }`}
                  >
                    {name}
                  </button>
                </li>
              )
            })}
          </ul>

          <div className="mt-8 rounded-2xl bg-heat p-4 text-ink md:p-6 [&_form]:mt-0">
            <PantryForm
              key={draft.seed.key}
              compact
              id="home-pantry"
              initialValue={draft.seed.value}
              onValueChange={draft.setPantry}
              onSubmit={draft.submit}
              minimal
            />
          </div>

          {live.active && (
            <ol
              aria-label="Recipes for your pantry"
              className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              {live.items.map((hit, index) => (
                <li
                  key={hit.recipe.id}
                  className="home-rise"
                  style={stagger(index)}
                >
                  <Link
                    to={recipeHref(hit)}
                    className="group flex h-full flex-col justify-between gap-6 rounded-2xl bg-field/[0.06] p-5 ring-1 ring-field/10 transition-colors hover:bg-field/[0.1]"
                  >
                    <span className="font-display text-lead text-field group-hover:text-heat">
                      {hit.recipe.name}
                    </span>
                    <span className="flex items-center gap-3 text-small text-field/60">
                      <Ring
                        value={hit.pantry_coverage}
                        label={`${hit.matched_ingredients}/${hit.total_ingredients}`}
                      />
                      <span>
                        {hit.missing.length === 0 ? (
                          <span className="font-semibold text-heat">
                            Nothing to buy
                          </span>
                        ) : (
                          <>
                            Need{' '}
                            <span className="text-heat">
                              {hit.missing
                                .slice(0, 2)
                                .map((name) => pantryName(name).toLowerCase())
                                .join(', ')}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {live.unmatched.length > 0 && (
            <p className="mt-4 text-small text-field/60">
              Nothing on the shelf uses {live.unmatched.join(', ')}.
            </p>
          )}
        </div>
      </section>

      <section className="bg-heat section">
        <div className="shell grid gap-10 md:grid-cols-2">
          <h2
            className="font-display leading-[0.9]"
            style={scaled('--text-head')}
          >
            Ranked by what you’re missing.
          </h2>
          <p className="max-w-lg text-lead text-ink/80 md:pt-3">
            Every recipe is scored by how much of its list you already have.
            Missing ingredients stay on the card, so you know what the shop run
            is before you start.
          </p>
        </div>
      </section>

      <section className="on-ink bg-ink section text-field">
        <div className="shell">
          <h2
            className="font-display leading-[0.92]"
            style={scaled('--text-head')}
          >
            No accounts. No tracking.{' '}
            <span className="text-heat">No guesswork.</span>
          </h2>
          <p className="mt-6 max-w-2xl text-lead text-field/70">
            Nutrition comes from the recipe or its ingredients, never from thin
            air. No panel means nobody measured it.
          </p>
        </div>
      </section>
    </>
  )
}
