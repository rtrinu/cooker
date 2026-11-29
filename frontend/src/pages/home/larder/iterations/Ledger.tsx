import { Link } from 'react-router-dom'
import { recipeHref } from '../../matches'
import { stagger } from '../../motion'
import { clean } from '../../matches'
import { STAPLES } from '../../staples'
import {
  Caption,
  Count,
  MatchNotes,
  PantryInput,
  Staple,
  TickBox,
} from '../parts'
import { recipes, useMark, y, type Larder } from '../hooks'

// Column rules in the accent, as on a printed ledger.
const ruled = 'border-l border-accent/45'

// A stock book: what is in on the left folio, what it makes on the right,
// totalled at the foot with a double rule.
export default function Ledger({ larder }: { larder: Larder }) {
  const mark = useMark()
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(2)}>
      <div className="shell">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-b-2 border-ink pb-3">
          <h1
            className="font-display leading-none text-ink"
            style={{
              fontSize: 'calc(clamp(3rem, 8vw, 6.5rem) * var(--type-scale, 1))',
            }}
          >
            Stock book
          </h1>
          <Caption>Folio 1 · What’s in</Caption>
        </div>

        <div className="mt-10 grid gap-y-14 lg:grid-cols-2 lg:gap-x-12">
          <div className="min-w-0">
            <PantryInput larder={larder} />
            <div className="mt-8 border-y-2 border-ink">
              <div className="grid gap-x-6 sm:grid-cols-2">
                {[0, 1].map((column) => (
                  <div
                    key={column}
                    aria-hidden={column === 1 ? 'true' : undefined}
                    className={`grid grid-cols-[1fr_3.5rem] text-[0.6875rem] tracking-[0.18em] text-ink/70 uppercase ${column === 1 ? 'max-sm:hidden' : ''}`}
                  >
                    <span className="py-2">Item</span>
                    <span className={`${ruled} py-2 text-center`}>In</span>
                  </div>
                ))}
              </div>
              {/* Two columns of stock, read down then across. */}
              <ul
                aria-label="Staples"
                className="grid border-t border-ink/30 sm:grid-flow-col sm:grid-rows-9 sm:gap-x-6"
              >
                {STAPLES.map((name) => {
                  const on = larder.draft.has(name)
                  return (
                    <li
                      key={name}
                      className="grid grid-cols-[1fr_3.5rem] border-b border-ink/12"
                    >
                      <Staple
                        name={name}
                        larder={larder}
                        box={false}
                        quiet
                        className="w-full font-display text-lead text-ink"
                      ></Staple>
                      <span
                        aria-hidden="true"
                        className={`${ruled} grid place-items-center`}
                      >
                        {mark === 'tick' ? (
                          <TickBox on={on} />
                        ) : (
                          <span className="figures text-small text-ink/60">
                            {on ? '1' : '–'}
                          </span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="min-w-0 lg:sticky lg:top-6 lg:self-start"
          >
            <Caption>
              Folio 2 · {live.active ? 'Uses it' : 'On the books'}
            </Caption>
            <div className="mt-4 border-y-2 border-ink">
              <div className="grid grid-cols-[1fr_5.5rem] text-[0.6875rem] tracking-[0.18em] text-ink/70 uppercase">
                <span className="py-2">Recipe</span>
                <span className={`${ruled} py-2 text-center`}>To buy</span>
              </div>
              <ol className="border-t border-ink/30">
                {live.items.map((hit, index) => (
                  <li
                    key={hit.recipe.id}
                    className="home-rise grid grid-cols-[1fr_5.5rem] border-b border-ink/12"
                    style={stagger(index)}
                  >
                    <Link
                      to={recipeHref(hit)}
                      className="truncate py-3 pr-3 font-display text-lead text-ink hover:text-accent"
                    >
                      {clean(hit.recipe.name)}
                    </Link>
                    <span
                      className={`${ruled} figures grid place-items-center font-display text-lead text-accent`}
                    >
                      {hit.missing.length}
                    </span>
                  </li>
                ))}
                {!live.active &&
                  Array.from({ length: 6 }, (_, index) => (
                    <li
                      key={`ruled-${index}`}
                      aria-hidden="true"
                      className="grid h-[3.35rem] grid-cols-[1fr_5.5rem] border-b border-ink/12"
                    >
                      <span />
                      <span className={ruled} />
                    </li>
                  ))}
              </ol>
              {/* The total, double ruled at the foot of the column. */}
              <div className="grid grid-cols-[1fr_auto] items-baseline gap-4 pt-4 pb-3">
                <span className="font-display text-lead italic text-ink">
                  {live.active
                    ? `Closest ${live.items.length} of`
                    : `${recipes(total)} on the books`}
                </span>
                <span className="relative pb-1.5">
                  <Count
                    larder={larder}
                    className="figures font-display leading-[0.85] text-ink"
                    style={{
                      fontSize:
                        'calc(clamp(4.5rem, 9vw, 8rem) * var(--type-scale, 1))',
                    }}
                  />
                  {/* A double rule, redrawn left to right on each new total. */}
                  <span
                    key={total}
                    aria-hidden="true"
                    className="rule-draw absolute inset-x-0 bottom-0 h-[5px] border-y border-ink"
                  />
                </span>
              </div>
            </div>
            <div className="mt-6">
              <MatchNotes
                larder={larder}
                empty="Enter what’s in on the left folio. The right one balances it."
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
