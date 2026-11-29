import { useState } from 'react'
import { STAPLES } from '../../staples'
import {
  Caption,
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Staple,
  Tick,
  MoreStaples,
} from '../parts'
import { recipes, useMark, useNameCounts, y, type Larder } from '../hooks'

// The first nine entries a phone shows before More staples.
const FIRST = new Set(
  [...STAPLES].sort((a, b) => a.localeCompare(b)).slice(0, 9),
)

// Staples grouped under their initial, as a book's index sets them.
const GROUPS = Object.entries(
  [...STAPLES]
    .sort((a, b) => a.localeCompare(b))
    .reduce<Record<string, string[]>>((groups, name) => {
      const letter = name[0].toUpperCase()
      groups[letter] = [...(groups[letter] ?? []), name]
      return groups
    }, {}),
)

// The back of the book: the cupboard as index entries with dotted leaders,
// and the recipes it opens listed the same way.
export default function Index({ larder }: { larder: Larder }) {
  const mark = useMark()
  const counts = useNameCounts(STAPLES)
  const [all, setAll] = useState(false)
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(1.5)}>
      <div className="shell">
        <div className="flex items-end justify-between gap-6 border-b-2 border-ink pb-4">
          <h1 className="font-display text-[clamp(4.5rem,15vw,12rem)] leading-[0.78] italic text-ink">
            Index
          </h1>
          <Caption className="pb-2 text-right">
            Cupboard <span className="text-accent">&</span> recipes
          </Caption>
        </div>

        <div className="mt-10 grid gap-y-16 lg:grid-cols-12 lg:gap-x-10">
          <div className="min-w-0 lg:col-span-7">
            <Caption>Find in the cupboard</Caption>
            <PantryInput larder={larder} />

            <div className="mt-10 columns-2 gap-6 sm:gap-10 lg:columns-3">
              {GROUPS.map(([letter, names]) => (
                <div
                  key={letter}
                  className={`mb-4 break-inside-avoid ${!all && !names.some((name) => FIRST.has(name)) ? 'max-sm:hidden' : ''}`}
                >
                  <p className="font-display text-lead italic leading-none text-accent">
                    {letter}
                  </p>
                  <ul className="mt-1">
                    {names.map((name) => {
                      const on = larder.draft.has(name)
                      return (
                        <li
                          key={name}
                          className={
                            !all && !FIRST.has(name) ? 'max-sm:hidden' : ''
                          }
                        >
                          <Staple
                            name={name}
                            larder={larder}
                            box={false}
                            quiet
                            className="flex min-h-10 w-full items-baseline font-display text-lead text-ink"
                          >
                            <span aria-hidden="true" className="leader" />
                            <span className="flex w-12 shrink-0 items-baseline justify-end gap-1">
                              {on && mark === 'tick' && (
                                <Tick className="size-4 translate-y-0.5" />
                              )}
                              <span
                                className={`figures text-body ${on ? 'text-accent' : 'text-ink/60'}`}
                              >
                                {counts[name] ?? '·'}
                                <span className="sr-only"> recipes</span>
                              </span>
                            </span>
                          </Staple>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
            {!all && <MoreStaples onMore={() => setAll(true)} />}
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="min-w-0 lg:sticky lg:top-[calc(var(--header-h,5rem)+1.5rem)] lg:col-span-5 lg:self-start lg:border-l lg:border-ink/20 lg:pl-10"
          >
            <p className="flex items-baseline gap-4 font-display text-ink">
              <span className="text-lead capitalize">{recipes(total)}</span>
              <span aria-hidden="true" className="leader" />
              <Count
                larder={larder}
                className="figures leading-none"
                style={{
                  fontSize:
                    'calc(clamp(4.5rem, 9vw, 8.5rem) * var(--type-scale, 1))',
                }}
              />
            </p>
            <p className="mt-1 text-right font-display text-body italic text-accent">
              {live.active ? 'use something you have' : 'in the index'}
            </p>

            <MatchEntries
              items={live.items}
              className="mt-8 border-t border-ink/20 text-lead"
              rowClassName="py-3 border-b border-ink/12"
            />
            <div className="mt-6">
              <MatchNotes larder={larder} />
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
