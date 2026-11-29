import { STAPLES } from '../../staples'
import { Count, MatchEntries, MatchNotes, PantryInput, Staple } from '../parts'
import { recipes, y, type Larder } from '../hooks'

function Fleuron() {
  return (
    <p
      aria-hidden="true"
      className="text-center font-display text-title text-accent"
    >
      ❦
    </p>
  )
}

// A pocket book: one narrow column, the count set as its drop cap.
export default function Pocket({ larder }: { larder: Larder }) {
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(4)}>
      <div className="shell">
        <div className="mx-auto grid max-w-[34rem] lg:max-w-[74rem] lg:grid-cols-2 lg:gap-x-20">
          <div className="min-w-0">
            <Fleuron />
            <h1 className="mt-8 font-display text-[1.375rem] leading-[1.5] text-ink sm:text-[1.5rem]">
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
                ? `${recipes(total)} use what’s in the cupboard. The closest are opposite. `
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
              {STAPLES.map((name) => (
                <li key={name} className="border-b border-ink/12">
                  <Staple
                    name={name}
                    larder={larder}
                    className="w-full font-display text-lead text-ink"
                  />
                </li>
              ))}
            </ul>
          </div>

          <aside
            aria-label="Recipes for your pantry"
            className="mt-14 min-w-0 lg:sticky lg:top-8 lg:mt-0 lg:self-start lg:border-l lg:border-ink/15 lg:pl-20"
          >
            <Fleuron />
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
