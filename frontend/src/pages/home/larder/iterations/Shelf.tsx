import type { CSSProperties } from 'react'
import { scaled } from '../../motion'
import { STAPLES } from '../../staples'
import {
  Caption,
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Staple,
  Tick,
} from '../parts'
import { recipes, useMark, y, type Larder } from '../hooks'

// A gummed jar label with a double rule, the way a larder is labelled.
const label =
  'relative w-full justify-center rounded-[999px] border border-ink/60 bg-field px-3 py-2 font-display text-lead text-ink shadow-[inset_0_0_0_3px_var(--color-field),inset_0_0_0_4px_color-mix(in_srgb,var(--color-ink)_35%,transparent)]'

// Jars on shelves. Ticking one stamps its label; the count hangs on a tag
// beside the shelves, with what it makes beneath.
export default function Shelf({ larder }: { larder: Larder }) {
  const mark = useMark()
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(2)}>
      <div className="shell grid gap-y-12 lg:grid-cols-12 lg:gap-x-10">
        <div className="min-w-0 lg:col-span-8">
          <Caption>The larder</Caption>
          <h1
            className="mt-4 font-display leading-[0.92] text-ink"
            style={scaled('--text-head')}
          >
            What’s on <em className="text-accent">the shelf?</em>
          </h1>
          <PantryInput larder={larder} />

          {/* Shelves: one continuous board per row of jars. */}
          <ul
            aria-label="Staples"
            className="mt-10 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
          >
            {STAPLES.map((name, index) => {
              const on = larder.draft.has(name)
              return (
                <li
                  key={name}
                  className="border-b-[3px] border-ink/85 px-1.5 pt-6 pb-2 shadow-[0_6px_0_-3px_color-mix(in_srgb,var(--color-ink)_14%,transparent)] sm:px-2.5"
                >
                  <Staple
                    name={name}
                    larder={larder}
                    box={false}
                    quiet
                    className={label}
                  >
                    {on && mark === 'tick' && (
                      <span
                        aria-hidden="true"
                        className="larder-stamp absolute -top-3 -right-1 grid size-9 place-items-center rounded-full border-[1.5px] border-accent bg-field"
                        style={
                          {
                            '--tilt': `${index % 2 ? 8 : -7}deg`,
                          } as CSSProperties
                        }
                      >
                        <Tick className="size-5" />
                      </span>
                    )}
                  </Staple>
                </li>
              )
            })}
          </ul>
        </div>

        <aside
          aria-label="Recipes for your pantry"
          className="min-w-0 lg:sticky lg:top-6 lg:col-span-4 lg:self-start"
        >
          {/* The tag: a label hung from a string at its punched hole. */}
          <div className="relative mx-auto w-full max-w-[22rem] rotate-[1.5deg] rounded-[1.25rem] border border-ink/60 bg-field px-7 pt-10 pb-6 shadow-[0_16px_36px_-22px_color-mix(in_srgb,var(--color-ink)_55%,transparent)]">
            <span
              aria-hidden="true"
              className="absolute top-4 left-1/2 size-3 -translate-x-1/2 rounded-full border border-ink/50 bg-heat"
            />
            <Caption className="text-center">
              {live.active ? 'Use what you have' : 'In the index'}
            </Caption>
            <p className="mt-2 text-center font-display leading-[0.85] text-ink">
              <Count
                larder={larder}
                className="figures"
                style={{
                  fontSize:
                    'calc(clamp(5rem, 8vw, 7rem) * var(--type-scale, 1))',
                }}
              />
              <em className="mt-1 block text-title text-accent">
                {recipes(total)}
              </em>
            </p>
          </div>

          <MatchEntries
            items={live.items}
            className="mt-10 border-t border-ink/20 text-lead"
            rowClassName="py-3 border-b border-ink/12"
          />
          <div className="mt-6">
            <MatchNotes
              larder={larder}
              empty="Take a few jars down. What they make is listed here."
            />
          </div>
        </aside>
      </div>
    </section>
  )
}
