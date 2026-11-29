import { useState } from 'react'
import { STAPLES } from '../../staples'
import {
  Caption,
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Staple,
  MoreStaples,
} from '../parts'
import { recipes, y, type Larder } from '../hooks'

// A contents page: Part one is the cupboard, Part two is the chapters it
// opens, and the count is the size of this edition.
export default function Contents({ larder }: { larder: Larder }) {
  const [all, setAll] = useState(false)
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(2)}>
      <div className="shell">
        <div className="grid items-end gap-6 border-b border-ink/25 pb-6 sm:grid-cols-[1fr_auto]">
          <h1
            className="font-display leading-[0.8] text-ink"
            style={{
              fontSize:
                'calc(clamp(4rem, 12vw, 10.5rem) * var(--type-scale, 1))',
            }}
          >
            Contents
          </h1>
          <p className="flex items-end gap-4 sm:flex-col sm:items-end sm:gap-1">
            <Count
              larder={larder}
              className="figures font-display leading-[0.8] text-accent"
              style={{
                fontSize:
                  'calc(clamp(5.5rem, 9vw, 8rem) * var(--type-scale, 1))',
              }}
            />
            <span className="pb-2 text-small italic text-ink/75 sm:pb-0">
              {recipes(total)}
              {live.active ? ' use something you have' : ' in this edition'}
            </span>
          </p>
        </div>

        <div className="mt-12 grid gap-y-14 lg:grid-cols-12 lg:gap-x-12">
          <div className="min-w-0 lg:col-span-5">
            <Caption>Part one</Caption>
            <h2 className="mt-3 font-display text-title italic text-ink">
              What’s in the cupboard
            </h2>
            <div className="input-lead">
              <PantryInput larder={larder} />
            </div>
            <ul
              aria-label="Staples"
              className="mt-8 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-2"
            >
              {STAPLES.map((name, index) => (
                <li
                  key={name}
                  className={`border-b border-ink/12 ${!all && index >= 9 ? 'max-sm:hidden' : ''}`}
                >
                  <Staple
                    name={name}
                    larder={larder}
                    className="w-full font-display text-body text-ink sm:text-lead"
                  />
                </li>
              ))}
            </ul>
            {!all && <MoreStaples onMore={() => setAll(true)} />}
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="min-w-0 lg:sticky lg:top-[calc(var(--header-h,5rem)+1.5rem)] lg:col-span-7 lg:self-start"
          >
            <Caption>Part two</Caption>
            <h2 className="mt-3 font-display text-title italic text-ink">
              {live.active ? 'What it cooks' : 'Chapters to come'}
            </h2>
            {live.active && (
              <p className="mt-6 text-right text-[0.6875rem] tracking-[0.18em] text-ink/60 uppercase">
                To buy
              </p>
            )}
            <MatchEntries
              items={live.items}
              numbering="roman"
              figure
              className="mt-2 text-lead sm:text-[clamp(1.5rem,0.9rem+1.3vw,2.25rem)]"
              rowClassName="py-3 sm:py-4"
            />
            <div className="mt-6">
              <MatchNotes
                larder={larder}
                empty="Tick what you have in Part one. Each recipe it opens becomes a chapter."
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
