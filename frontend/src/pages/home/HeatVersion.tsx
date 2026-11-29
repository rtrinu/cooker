import { useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { getStats } from '../../api/client'
import PantryForm from '../../components/PantryForm'
import ImageSlot from './ImageSlot'
import LiveBar from './LiveBar'
import { coverage, plural, recipeHref } from './matches'
import { scaled, stagger } from './motion'
import RollingNumber from './RollingNumber'
import { STAPLES } from './staples'
import { useLiveMatches } from './useLiveMatches'
import { usePantryDraft } from './usePantryDraft'

const STEPS = [
  ['Type what you have.', 'Eggs, flour, butter. No account, no quantities.'],
  ['It ranks the recipes.', 'The closest match comes first.'],
  ['You cook the closest one.', 'Missing ingredients stay visible.'],
]

// The original palette as a poster that answers back: the count is the
// headline, and it moves every time the pantry does.
export default function HeatVersion() {
  const draft = usePantryDraft()
  const live = useLiveMatches(draft.pantry, 5)
  // "what you have" sets the smallest line the poster ever needs to fit.
  const fitChars = Math.max(13, draft.pantry.length)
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
      <section className="bg-heat">
        <div className="shell grid gap-10 pb-16 pt-6 md:pb-24 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-7">
            <div
              className="heat-fit"
              style={{ '--fit-chars': fitChars } as CSSProperties}
            >
              <PantryForm
                key={draft.seed.key}
                hero
                id="home-pantry"
                initialValue={draft.seed.value}
                onValueChange={draft.setPantry}
                onSubmit={draft.submit}
                minimal
              />
            </div>
            <div className="mt-8">
              <p className="text-small font-semibold text-ink/80">
                Or tap what’s always there
              </p>
              <ul className="mt-3 -ml-2 flex flex-wrap gap-x-1 gap-y-1">
                {STAPLES.map((name) => {
                  const on = draft.has(name)
                  return (
                    <li key={name}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => draft.toggle(name)}
                        className={`min-h-11 px-2 font-display text-lead uppercase transition-colors ${
                          on
                            ? 'home-press bg-ink text-heat'
                            : 'text-ink/70 hover:text-ink'
                        }`}
                      >
                        {name}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="on-ink flex flex-col bg-ink p-6 text-field md:p-8 lg:col-span-5"
          >
            <p className="text-lead text-field/80" aria-live="polite">
              {live.active
                ? `${plural(total, 'Recipe uses', 'Recipes use')} what you have`
                : 'Recipes in the index'}
            </p>
            <p
              className="mt-4 font-display tabular-nums leading-[0.82] text-heat"
              style={scaled('--text-mega')}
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

            <ol className="mt-8 space-y-1">
              {live.items.map((hit, index) => (
                <li
                  key={hit.recipe.id}
                  className="home-rise"
                  style={stagger(index)}
                >
                  <Link
                    to={recipeHref(hit)}
                    className="group block py-3 focus-visible:outline-offset-0"
                  >
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="font-display text-lead uppercase text-field group-hover:text-heat">
                        {hit.recipe.name}
                      </span>
                      <span className="shrink-0 text-small tabular-nums text-field/60">
                        {coverage(hit)}
                      </span>
                    </span>
                    <span className="mt-2 block h-1 bg-field/10">
                      <span
                        className="meter-fill block h-full bg-heat"
                        style={{ width: `${hit.pantry_coverage * 100}%` }}
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            {!live.active && (
              <p className="mt-2 max-w-xs text-body text-field/70">
                Type an ingredient or tap one. The closest recipes show up here.
              </p>
            )}
            {live.unmatched.length > 0 && (
              <p className="mt-4 text-small text-field/60">
                No recipe uses {live.unmatched.join(', ')}.
              </p>
            )}
          </aside>
        </div>
      </section>

      <section className="on-ink bg-ink section text-field">
        <ol className="shell grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map(([title, body], index) => (
            <li key={title}>
              <div className="mb-8 text-field">
                <ImageSlot name={title} />
              </div>
              <p
                aria-hidden="true"
                className="font-display leading-none text-heat"
                style={scaled('--text-poster')}
              >
                0{index + 1}
              </p>
              <h2 className="mt-4 font-display text-title">{title}</h2>
              <p className="mt-3 max-w-[30ch] text-body text-field/70">
                {body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-heat section">
        <div className="shell">
          <h2 className="font-display" style={scaled('--text-head')}>
            No accounts.
            <br />
            No tracking.
            <br />
            No guesswork.
          </h2>
          <p className="mt-6 max-w-2xl text-lead text-ink/80">
            Nutrition comes from the recipe or its ingredients, never from thin
            air. No panel means nobody measured it.
          </p>
        </div>
      </section>
    </>
  )
}
