import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { recipeHref } from '../../matches'
import { scaled, stagger } from '../../motion'
import { clean, toBuy } from '../../matches'
import { STAPLES } from '../../staples'
import { Count, MatchNotes, PantryInput, Staple } from '../parts'
import { recipes, y, type Larder } from '../hooks'

// The pencil ring round the margin figure, redrawn whenever it changes.
function Ring({ value }: { value: number }) {
  return (
    <svg
      key={value}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -top-[14%] -left-[16%] h-[128%] w-[132%] overflow-visible text-accent"
    >
      <path
        d="M62 5C28 1 3 20 4 51s24 46 50 45c29-1 43-23 41-50C93 19 74 4 40 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        className="home-draw"
      />
    </svg>
  )
}

// One column of prose; the count is a note circled in the margin and the
// recipes are its footnotes.
export default function Margins({ larder }: { larder: Larder }) {
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(3)}>
      <div className="shell grid gap-y-10 lg:grid-cols-12 lg:gap-x-10">
        <aside
          aria-label="Recipes for your pantry"
          className="min-w-0 lg:col-span-2 lg:sticky lg:top-[calc(var(--header-h,5rem)+1.5rem)] lg:self-start lg:pt-3"
        >
          <p className="flex items-center gap-6 lg:block">
            <span className="relative inline-block px-2 font-display leading-[0.9] text-ink">
              <Count
                larder={larder}
                style={{
                  fontSize:
                    'calc(clamp(4.5rem, 8vw, 7.5rem) * var(--type-scale, 1))',
                }}
              />
              {live.active && <Ring value={total} />}
            </span>
            <em className="block font-display text-lead text-accent lg:mt-5">
              {live.active
                ? `${recipes(total)} use something you have`
                : `${recipes(total)} in the book`}
            </em>
          </p>
        </aside>

        <div className="min-w-0 lg:col-span-7 lg:col-start-4">
          <h1
            className="font-display leading-[1.02] text-ink"
            style={scaled('--text-head')}
          >
            In the cupboard <em className="text-accent">today</em>:
          </h1>
          <PantryInput larder={larder} />
          <p className="mt-8 max-w-[38ch] font-display text-[1.5rem] leading-[1.6] text-ink/85">
            Most weeks there’s{' '}
            {STAPLES.map((name, index) => (
              <Fragment key={name}>
                <Staple
                  name={name.toLowerCase()}
                  larder={larder}
                  inline
                  className="font-display text-[1.5rem] leading-[1.6] text-ink [&_.mark-word]:underline [&_.mark-word]:decoration-ink/25 [&_.mark-word]:decoration-1 [&_.mark-word]:underline-offset-[0.22em] hover:[&_.mark-word]:decoration-accent"
                >
                  {index < STAPLES.length - 2
                    ? ','
                    : index === STAPLES.length - 1
                      ? '.'
                      : ''}
                </Staple>{' '}
                {index === STAPLES.length - 2 && 'and '}
              </Fragment>
            ))}
          </p>

          <div className="mt-12 border-t border-ink/25 pt-5">
            <ol className="space-y-2">
              {live.items.map((hit, index) => (
                <li
                  key={hit.recipe.id}
                  className="home-rise flex gap-3 text-body"
                  style={stagger(index)}
                >
                  <sup className="figures w-5 shrink-0 top-0 pt-[0.3rem] text-[0.75rem] leading-none text-accent">
                    {index + 1}
                  </sup>
                  <Link
                    to={recipeHref(hit)}
                    className="min-w-0 font-display text-lead text-ink hover:text-accent"
                  >
                    {clean(hit.recipe.name)}
                    <span className="text-body italic text-accent">
                      {' '}
                      — {toBuy(hit)}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            <MatchNotes
              larder={larder}
              empty="Tap a word or write a list. The footnotes fill in."
            />
          </div>
        </div>
      </div>
    </section>
  )
}
