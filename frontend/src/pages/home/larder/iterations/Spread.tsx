import { useState } from 'react'
import { scaled } from '../../motion'
import RecipePills from '../../RecipePills'
import { STAPLES } from '../../staples'
import { Caption, Count, MatchNotes, PantryInput, Staple } from '../parts'
import { recipes, y, type Larder } from '../hooks'

// Two facing pages: the left is the larder you tick off, the right is what
// it lets you cook.
export default function Spread({ larder }: { larder: Larder }) {
  const { live, total } = larder
  // Phones show nine staples until asked, so the answer is not a thousand
  // pixels below the question.
  const [all, setAll] = useState(false)

  return (
    <section className="larder-y" style={y(1.5)}>
      <div className="shell grid pb-10 lg:grid-cols-2">
        <div className="min-w-0 border-ink/20 lg:border-r lg:pr-14 lg:shadow-[inset_-28px_0_28px_-28px_color-mix(in_srgb,var(--color-ink)_22%,transparent)]">
          <Caption>The larder</Caption>
          <h1
            className="mt-4 font-display leading-[0.92] text-ink"
            style={scaled('--text-head')}
          >
            What’s in <em className="text-accent">the cupboard?</em>
          </h1>
          <PantryInput larder={larder} />

          <ul
            aria-label="Staples"
            className="mt-10 grid grid-cols-2 gap-x-8 border-t border-ink/20 sm:grid-cols-3"
          >
            {STAPLES.map((name, index) => (
              <li
                key={name}
                className={`border-b border-ink/12 ${!all && index >= 9 ? 'max-sm:hidden' : ''}`}
              >
                <Staple
                  name={name}
                  larder={larder}
                  className="w-full font-display text-lead text-ink"
                />
              </li>
            ))}
          </ul>
          {!all && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="mt-3 inline-flex min-h-11 items-center font-display text-lead italic text-accent underline decoration-1 underline-offset-4 sm:hidden"
            >
              More staples
            </button>
          )}
        </div>

        <aside
          aria-label="Recipes for your pantry"
          className="relative mt-14 min-w-0 lg:sticky lg:top-[calc(var(--header-h,5rem)+1.5rem)] lg:mt-0 lg:self-start lg:pl-14"
        >
          <Caption>
            {live.active ? 'Use something you have' : 'In the index'}
          </Caption>
          <p className="mt-4 font-display leading-[0.85] text-ink">
            <Count
              larder={larder}
              style={{
                fontSize:
                  'calc(clamp(6.5rem, 14vw, 13.5rem) * var(--type-scale, 1))',
              }}
            />
            <em className="mt-1 block text-title text-accent">
              {recipes(total)}
            </em>
          </p>
          <div className="mt-10">
            <RecipePills items={live.items} />
          </div>
          <div className="mt-6">
            <MatchNotes
              larder={larder}
              empty="Tick a few things on the left page. The recipes they open turn up here."
            />
          </div>
        </aside>
        {/* Folios: one row under both pages, so they share a baseline. */}
        <p
          aria-hidden="true"
          className="hidden justify-between pt-6 font-display text-small italic text-ink/55 lg:col-span-2 lg:flex"
        >
          <span>4</span>
          <span>5</span>
        </p>
      </div>
    </section>
  )
}
