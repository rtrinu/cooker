import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getStats } from '../../api/client'
import PantryForm from '../../components/PantryForm'
import ImageSlot from './ImageSlot'
import LiveBar from './LiveBar'
import RecipePills from './RecipePills'
import { plural } from './matches'
import { scaled } from './motion'
import RollingNumber from './RollingNumber'
import { STAPLES } from './staples'
import { useLiveMatches } from './useLiveMatches'
import { usePantryDraft } from './usePantryDraft'

const NOTES = [
  ['i.', 'Write it down.', 'What’s in the cupboard, in any order.'],
  ['ii.', 'It reads the list.', 'Plurals, spellings and aliases all count.'],
  [
    'iii.',
    'It turns to the page.',
    'Closest recipe first, missing items named.',
  ],
]

// A tick that draws itself like a pencil stroke (straight-ahead action).
function Tick() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="absolute -left-0.5 -top-1.5 size-7 overflow-visible text-accent"
    >
      <path
        d="M3 13.5c2.2 1.4 4 3.3 5.4 5.6C11.6 12 15.6 7.1 21.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        pathLength={1}
        className="home-draw"
      />
    </svg>
  )
}

// A cookbook spread: the left page is the larder you tick off, the right
// page is what it lets you cook.
export default function LarderVersion() {
  const draft = usePantryDraft()
  // Phones show the first nine staples until asked for the rest, so the
  // answer is not a thousand pixels below the question.
  const [allStaples, setAllStaples] = useState(false)
  const live = useLiveMatches(draft.pantry, 6)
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
        <div className="shell grid pb-16 pt-6 md:pb-24 lg:grid-cols-2">
          <div className="min-w-0 lg:pr-14">
            <p className="text-small tracking-[0.18em] text-ink/70 uppercase">
              The larder
            </p>
            <h1
              className="mt-4 font-display leading-[0.92] text-ink"
              style={scaled('--text-head')}
            >
              What’s in <em className="text-accent">the cupboard?</em>
            </h1>
            <PantryForm
              key={draft.seed.key}
              compact
              id="home-pantry"
              initialValue={draft.seed.value}
              onValueChange={draft.setPantry}
              onSubmit={draft.submit}
              minimal
            />

            <ul
              aria-label="Staples"
              className="mt-10 grid grid-cols-2 gap-x-8 border-t border-ink/20 sm:grid-cols-3"
            >
              {STAPLES.map((name, index) => {
                const on = draft.has(name)
                const folded = !allStaples && index >= 9
                return (
                  <li
                    key={name}
                    className={`border-b border-ink/12 ${folded ? 'max-sm:hidden' : ''}`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => draft.toggle(name)}
                      className="flex min-h-10 w-full items-center gap-3 text-left font-display text-lead text-ink"
                    >
                      {/* Keyed on state so the press plays on tick and untick. */}
                      <span
                        key={String(on)}
                        className={`relative size-5 shrink-0 border border-ink/50 ${
                          on ? 'home-box' : ''
                        }`}
                      >
                        {on && <Tick />}
                      </span>
                      <span>{name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!allStaples && (
              <button
                type="button"
                onClick={() => setAllStaples(true)}
                className="mt-3 inline-flex min-h-11 items-center font-display text-lead italic text-accent underline decoration-1 underline-offset-4 sm:hidden"
              >
                More staples
              </button>
            )}
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="mt-14 min-w-0 border-ink/20 lg:sticky lg:top-6 lg:mt-0 lg:self-start lg:border-l lg:pl-14"
          >
            <p
              className="text-small tracking-[0.18em] text-ink/70 uppercase"
              aria-live="polite"
            >
              {live.active ? 'Use what you have' : 'In the index'}
            </p>
            <p className="mt-4 font-display leading-[0.85] text-ink">
              <span
                className={`inline-block transition-opacity ${live.pending ? 'opacity-55' : ''}`}
                style={{
                  fontSize:
                    'calc(clamp(6.5rem, 14vw, 13.5rem) * var(--type-scale, 1))',
                }}
              >
                <RollingNumber value={total} />
              </span>
              <em className="mt-1 block text-title text-accent">
                {plural(total, 'recipe', 'recipes')}
              </em>
            </p>

            <div className="mt-10">
              <RecipePills items={live.items} />
            </div>
            {!live.active && (
              <p className="mt-6 max-w-sm font-display text-lead italic text-ink/80">
                Tick a few things on the left page. The recipes they open turn
                up here.
              </p>
            )}
            {live.unmatched.length > 0 && (
              <p className="mt-4 text-small text-ink/70">
                Nothing here uses {live.unmatched.join(', ')}.
              </p>
            )}
          </aside>
        </div>
      </section>

      <section className="bg-heat section">
        <ol className="shell grid gap-14 border-t border-ink/20 pt-14 md:grid-cols-3 md:gap-10 lg:gap-16">
          {NOTES.map(([numeral, title, body], index) => (
            // Staggered like facing pages: the middle note sits lower.
            <li key={title} className={index === 1 ? 'md:mt-24' : ''}>
              <div className="text-ink">
                <ImageSlot
                  name={title}
                  ratio={index === 1 ? 'aspect-square' : 'aspect-[4/5]'}
                />
              </div>
              <p className="mt-6 font-display text-title italic text-accent">
                {numeral}
              </p>
              <h2 className="mt-3 font-display text-title text-ink">{title}</h2>
              <p className="mt-3 max-w-[30ch] text-body text-muted-field">
                {body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-heat section-sm">
        <div className="shell">
          <h2
            className="font-display leading-[0.95]"
            style={scaled('--text-head')}
          >
            No accounts, no tracking,{' '}
            <em className="text-accent">no guesswork.</em>
          </h2>
          <p className="mt-6 max-w-2xl text-lead text-ink/75">
            Nutrition comes from the recipe or its ingredients, never from thin
            air. No panel means nobody measured it.
          </p>
        </div>
      </section>
    </>
  )
}
