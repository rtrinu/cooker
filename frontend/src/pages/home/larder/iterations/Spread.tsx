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
        <div className="min-w-0 lg:pr-14">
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
          <p
            aria-hidden="true"
            className="mt-12 hidden font-display text-small italic text-ink/55 lg:block"
          >
            4
          </p>
        </div>

        <aside
          aria-label="Recipes for your pantry"
          className="relative mt-14 min-w-0 border-ink/20 lg:sticky lg:top-6 lg:mt-0 lg:self-start lg:border-l lg:pl-14 lg:shadow-[inset_28px_0_28px_-28px_color-mix(in_srgb,var(--color-ink)_22%,transparent)]"
        >
          <Caption>
            {live.active ? 'Use what you have' : 'In the index'}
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
          <p
            aria-hidden="true"
            className="mt-12 hidden text-right font-display text-small italic text-ink/55 lg:block"
          >
            5
          </p>
        </aside>
      </div>
    </section>
  )
}
