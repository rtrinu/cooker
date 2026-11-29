import { Fragment, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { STAPLES } from '../../staples'
import { clean, recipeHref, toBuy } from '../../matches'
import {
  Caption,
  Count,
  MatchEntries,
  MatchNotes,
  PantryInput,
  Staple,
} from '../parts'
import { recipes, y, type Larder } from '../hooks'

// A recipe box: you write the cupboard on the front card, and the closest
// recipes are the cards standing behind it.
export default function Box({ larder }: { larder: Larder }) {
  const { live, total } = larder
  // Nearest the front card is the closest recipe, so the fan is read from
  // the front back: the furthest card is drawn first.
  const behind = live.items.slice(0, 3).reverse()
  const blanks = Math.max(0, 2 - behind.length)

  return (
    <section className="larder-y overflow-x-clip" style={y(3)}>
      <div className="shell grid items-start gap-y-16 lg:grid-cols-12 lg:gap-x-10">
        <div className="min-w-0 lg:col-span-8">
          <div className="relative pt-[7.25rem] sm:pt-[7.75rem]">
            {/* Empty cards stand in the box until something fits. */}
            {Array.from({ length: blanks }, (_, index) => (
              <div
                key={`blank-${index}`}
                aria-hidden="true"
                className="ruled-card ruled-tab absolute inset-x-4 h-32 sm:inset-x-8"
                style={{
                  top: `${(index + (3 - blanks - behind.length)) * 2.25}rem`,
                  rotate: index ? '1.2deg' : '-1.4deg',
                }}
              />
            ))}
            {behind.map((hit, position) => {
              const rank = behind.length - position
              const depth = 3 - behind.length + position
              return (
                <Link
                  key={hit.recipe.id}
                  to={recipeHref(hit)}
                  className="ruled-card ruled-tab card-rise absolute inset-x-2 flex h-32 items-baseline justify-between gap-4 pt-2 pr-4 pl-[3.25rem] sm:inset-x-6 sm:pr-8 sm:pl-[4.5rem]"
                  style={
                    {
                      top: `${depth * 2.25}rem`,
                      '--tilt': `${[-0.8, 0.6, -0.25][depth]}deg`,
                      '--i': position,
                    } as CSSProperties
                  }
                >
                  <span className="min-w-0 truncate font-display text-body italic text-ink sm:text-lead">
                    <span className="mr-2 text-small not-italic text-ink/50">
                      {rank}
                    </span>
                    {clean(hit.recipe.name)}
                  </span>
                  <span className="shrink-0 text-small italic text-accent">
                    {toBuy(hit)}
                  </span>
                </Link>
              )
            })}

            <div
              className="ruled-card relative z-10 pb-10 pl-[3.25rem] sm:pl-[4.5rem] pr-5 sm:pr-10"
              style={{ rotate: '-0.6deg' }}
            >
              <div className="flex h-[4.5rem] items-center justify-between gap-4">
                <h1 className="font-display text-[1.5rem] leading-none italic text-ink sm:text-[2.25rem]">
                  From the cupboard
                </h1>
                <span className="shrink-0 font-display text-small italic text-accent">
                  No. {total || '—'}
                </span>
              </div>
              <div className="box-input">
                <PantryInput larder={larder} />
              </div>
              <p className="font-display text-[1.375rem] leading-[2.5rem] text-ink/80 lg:text-[1.625rem]">
                {STAPLES.map((name, index) => (
                  <Fragment key={name}>
                    <Staple
                      name={name}
                      larder={larder}
                      inline
                      className="font-display text-[1.375rem] leading-[2.5rem] lg:text-[1.625rem]"
                    >
                      {index < STAPLES.length - 1 ? ',' : '.'}
                    </Staple>{' '}
                  </Fragment>
                ))}
              </p>
            </div>
          </div>
        </div>

        <aside
          aria-label="Recipes for your pantry"
          className="min-w-0 lg:sticky lg:top-[calc(var(--header-h,5rem)+1.5rem)] lg:col-span-4 lg:self-start lg:pt-12"
        >
          <Caption>
            {live.active ? 'Cards that fit' : 'Cards in the box'}
          </Caption>
          <p className="mt-3 font-display leading-[0.82] text-ink">
            <Count
              larder={larder}
              style={{
                fontSize:
                  'calc(clamp(6rem, 12vw, 11rem) * var(--type-scale, 1))',
              }}
            />
            <em className="mt-2 block text-title text-accent">
              {recipes(total)}
            </em>
          </p>
          {live.items.length > 3 && (
            <p className="mt-8 font-display text-body italic text-ink/70">
              And {live.items.length - 3} more
            </p>
          )}
          <MatchEntries
            items={live.items.slice(3)}
            className="mt-3 border-t border-ink/20 text-lead"
            rowClassName="py-3 border-b border-ink/12"
          />
          <div className="mt-6">
            <MatchNotes
              larder={larder}
              empty="Write on the card, or tap what’s there. The cards that fit come forward."
            />
          </div>
        </aside>
      </div>
    </section>
  )
}
