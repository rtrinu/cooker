import { Fragment } from 'react'
import { STAPLES } from '../../staples'
import { clean } from '../../matches'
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
  const behind = live.items.slice(0, 2)

  return (
    <section className="larder-y overflow-x-clip" style={y(3)}>
      <div className="shell grid items-start gap-y-16 lg:grid-cols-12 lg:gap-x-10">
        <div className="min-w-0 lg:col-span-8">
          <div className="relative pt-10 sm:pt-12">
            {/* The cards behind: tabs with the two closest recipes. */}
            {behind.map((hit, index) => (
              <div
                key={hit.recipe.id}
                aria-hidden="true"
                className="ruled-card home-rise absolute inset-x-3 top-0 h-24 sm:inset-x-6"
                style={{
                  rotate: index === 0 ? '1.4deg' : '-1.8deg',
                  translate: `0 ${index === 0 ? 1.6 : 0}rem`,
                  zIndex: 0,
                }}
              >
                <p className="truncate pr-4 pl-[3.25rem] sm:px-[4.5rem] pt-2.5 font-display text-body italic text-ink/70">
                  {clean(hit.recipe.name)}
                </p>
              </div>
            ))}

            <div
              className="ruled-card relative z-10 pb-10 pl-[3.25rem] sm:pl-[4.5rem] pr-5 sm:pr-10"
              style={{ rotate: '-0.6deg' }}
            >
              <div className="flex h-[4.5rem] items-center justify-between gap-4">
                <h1 className="font-display text-[1.5rem] leading-none italic text-ink sm:text-[2.25rem]">
                  From the cupboard
                </h1>
                <span className="shrink-0 font-display text-small italic text-accent">
                  No. {larder.indexTotal || '—'}
                </span>
              </div>
              <div className="box-input">
                <PantryInput larder={larder} />
              </div>
              <p className="font-display text-[1.375rem] leading-[2.5rem] text-ink/80">
                {STAPLES.map((name, index) => (
                  <Fragment key={name}>
                    <Staple
                      name={name}
                      larder={larder}
                      inline
                      className="font-display text-[1.375rem] leading-[2.5rem]"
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
          className="min-w-0 lg:sticky lg:top-6 lg:col-span-4 lg:self-start lg:pt-12"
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
          <MatchEntries
            items={live.items}
            className="mt-8 border-t border-ink/20 text-lead"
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
