import { useState } from 'react'
import { STAPLES } from '../../staples'
import {
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Staple,
  MoreStaples,
} from '../parts'
import { recipes, y, type Larder } from '../hooks'

// A pocket book: one narrow column, the count set as its drop cap.
export default function Pocket({ larder }: { larder: Larder }) {
  const [all, setAll] = useState(false)
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(2)}>
      <div className="shell">
        <div className="pocket-book mx-auto grid max-w-[34rem] px-6 py-8 sm:px-10 lg:max-w-[60rem] lg:grid-cols-2 lg:p-0">
          <div className="min-w-0 lg:py-10 lg:pr-12 lg:pl-14">
            <h1 className="font-display text-[1.375rem] leading-[1.5] text-ink sm:text-[1.5rem]">
              <span
                className="float-left mr-3 -mb-2 font-display leading-[0.74] text-accent"
                style={{
                  fontSize:
                    'calc(clamp(6rem, 18vw, 9.5rem) * var(--type-scale, 1))',
                }}
              >
                <Count larder={larder} className="figures" />
              </span>
              {live.active
                ? `${recipes(total)} use what’s in the cupboard. The closest come first. `
                : `${recipes(total)} in the book. Say what’s in the cupboard and it finds the ones you can make. `}
              <em className="text-ink/70">No account, no tracking.</em>
            </h1>
            <div className="clear-both pt-2">
              <div className="input-lead">
                <PantryInput larder={larder} />
              </div>
            </div>

            <ul
              aria-label="Staples"
              className="mt-10 grid grid-cols-2 gap-x-8 border-t border-ink/20"
            >
              {STAPLES.map((name, index) => (
                <li
                  key={name}
                  className={`border-b border-ink/12 ${!all && index >= 9 ? 'max-sm:hidden' : ''}`}
                >
                  <Staple
                    name={name}
                    larder={larder}
                    className="w-full font-display text-lead text-ink lg:min-h-10 lg:text-body"
                  />
                </li>
              ))}
            </ul>
            {!all && <MoreStaples onMore={() => setAll(true)} />}
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="mt-14 min-w-0 lg:mt-0 lg:py-10 lg:pr-14 lg:pl-12"
          >
            <MatchEntries
              items={live.items}
              numbering="arabic"
              className="mt-8 text-lead"
              rowClassName="py-2.5"
            />
            <div className="mt-6 text-center">
              <MatchNotes
                larder={larder}
                empty="Tick a few. The book opens at the right pages."
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
