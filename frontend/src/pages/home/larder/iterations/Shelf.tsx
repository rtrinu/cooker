import type { CSSProperties } from 'react'
import { scaled } from '../../motion'
import { STAPLES } from '../../staples'
import {
  Caption,
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Marked,
} from '../parts'
import { recipes, useMark, y, type Larder } from '../hooks'

// Jars differ like a real shelf's: height, lid and shoulder (rem / %).
const JARS = [
  { height: 6.5, lid: 58, shoulder: 0.9 },
  { height: 7.5, lid: 46, shoulder: 1.6 },
  { height: 6.75, lid: 64, shoulder: 0.6 },
  { height: 7.75, lid: 50, shoulder: 1.2 },
  { height: 6.25, lid: 60, shoulder: 1.8 },
  { height: 7.25, lid: 44, shoulder: 0.9 },
]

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
            className="mt-10 grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-6"
          >
            {STAPLES.map((name, index) => {
              const on = larder.draft.has(name)
              const jar = JARS[index % JARS.length]
              return (
                <li
                  key={name}
                  className="flex items-end border-b-[3px] border-ink/85 px-1.5 pt-5 pb-0 shadow-[0_6px_0_-3px_color-mix(in_srgb,var(--color-ink)_14%,transparent)] sm:px-2.5"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => larder.draft.toggle(name)}
                    className="group flex w-full flex-col items-center"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 rounded-[3px] bg-ink/85 transition-transform group-hover:-translate-y-0.5"
                      style={{ width: `${jar.lid}%` }}
                    />
                    <span
                      aria-hidden="true"
                      className="h-1.5 border-x border-ink/45"
                      style={{ width: `${jar.lid - 8}%` }}
                    />
                    <span
                      key={String(on)}
                      className={`relative flex w-full items-end justify-center rounded-b-[1.15rem] pb-3 border border-ink/50 bg-[color-mix(in_srgb,var(--color-field)_45%,transparent)] ${on ? 'jar-knock' : ''}`}
                      style={{
                        height: `${jar.height}rem`,
                        borderTopLeftRadius: `${jar.shoulder}rem`,
                        borderTopRightRadius: `${jar.shoulder}rem`,
                      }}
                    >
                      <span className="relative w-[86%] rounded-[3px] bg-field px-1 py-2 text-center font-display text-body leading-tight text-ink shadow-[inset_0_0_0_2px_var(--color-field),inset_0_0_0_3px_color-mix(in_srgb,var(--color-ink)_32%,transparent)]">
                        <Marked on={on}>{name}</Marked>
                      </span>
                      {on && mark === 'tick' && (
                        <span
                          aria-hidden="true"
                          className="jar-stamp grid size-[2.9rem] place-items-center rounded-full border-2 border-accent font-display text-[0.75rem] tracking-[0.14em] uppercase text-accent shadow-[inset_0_0_0_3px_var(--color-field),inset_0_0_0_4px_var(--color-accent)]"
                          style={
                            {
                              left: '50%',
                              top: `${((jar.height - 3.4) / 2 / jar.height) * 100}%`,
                              '--tilt': `${index % 3 === 0 ? -12 : index % 3 === 1 ? 9 : -5}deg`,
                            } as CSSProperties
                          }
                        >
                          In
                        </span>
                      )}
                    </span>
                  </button>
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
              {live.active ? 'Use something you have' : 'In the index'}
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
