import { Link } from 'react-router-dom'
import { recipeHref } from '../../matches'
import { stagger } from '../../motion'
import { clean, toBuy } from '../../matches'
import { STAPLES } from '../../staples'
import { Caption, Count, MatchNotes, PantryInput, Staple } from '../parts'
import { recipes, y, type Larder } from '../hooks'

const today = new Date().toLocaleDateString('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

// A front page dated today: the count is the headline, the cupboard the
// lead column, and each match a story.
export default function Almanac({ larder }: { larder: Larder }) {
  const { live, total } = larder

  return (
    <section className="larder-y" style={y(1.5)}>
      <div className="shell">
        <header className="border-y-[3px] border-double border-ink py-3 text-center">
          <p
            className="font-display leading-[0.95] text-ink"
            style={{
              fontSize:
                'calc(clamp(3rem, 8vw, 6.75rem) * var(--type-scale, 1))',
            }}
          >
            The Larder
          </p>
        </header>
        <div className="grid grid-cols-2 border-b border-ink py-2 text-[0.6875rem] tracking-[0.18em] text-ink/75 uppercase sm:grid-cols-3">
          <span>{larder.indexTotal || '—'} recipes on file</span>
          <span className="order-first col-span-2 pb-1 text-center sm:order-none sm:col-span-1 sm:pb-0">
            {today}
          </span>
          <span className="text-right">Free · no account</span>
        </div>

        <h1
          className="mt-8 max-w-[22ch] font-display leading-[0.95] text-ink"
          style={{
            fontSize: 'calc(clamp(2.5rem, 6vw, 5.5rem) * var(--type-scale, 1))',
          }}
          aria-live="polite"
        >
          <Count larder={larder} className="figures text-accent" />{' '}
          {live.active
            ? `${recipes(total)} from what’s in the cupboard`
            : `${recipes(total)}, and one of them is dinner`}
        </h1>

        <div className="mt-10 grid border-t border-ink lg:grid-cols-12">
          <div className="min-w-0 py-6 lg:col-span-5 lg:pr-8">
            <Caption>Your cupboard</Caption>
            <div className="input-lead">
              <PantryInput larder={larder} />
            </div>
            <ul aria-label="Staples" className="mt-6 grid grid-cols-2 gap-x-6">
              {STAPLES.map((name) => (
                <li key={name} className="border-b border-ink/12">
                  <Staple
                    name={name}
                    larder={larder}
                    className="w-full font-display text-body text-ink"
                  />
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 border-t border-ink/25 py-6 lg:col-span-7 lg:border-t-0 lg:border-l lg:pl-8">
            <Caption>{live.active ? 'Closest first' : 'Today’s paper'}</Caption>
            <ol className="mt-4 grid gap-x-8 sm:grid-cols-2">
              {live.items.map((hit, index) => (
                <li
                  key={hit.recipe.id}
                  className={`home-rise border-b border-ink/15 py-5 ${index === 0 ? 'sm:col-span-2' : ''}`}
                  style={stagger(index)}
                >
                  <p className="text-[0.6875rem] tracking-[0.18em] text-accent uppercase">
                    {toBuy(hit)}
                  </p>
                  <Link
                    to={recipeHref(hit)}
                    className={`mt-2 block font-display leading-[1.02] text-ink hover:text-accent ${index === 0 ? 'text-head' : 'text-title'}`}
                  >
                    {clean(hit.recipe.name)}
                  </Link>
                  {hit.matched.length > 0 && (
                    <p className="mt-2 text-small text-ink/70">
                      Uses your {hit.matched.join(', ').toLowerCase()}.
                    </p>
                  )}
                </li>
              ))}
            </ol>
            <MatchNotes
              larder={larder}
              empty="Tick what’s in the cupboard and the page fills, closest recipe first."
            />
          </div>
        </div>
      </div>
    </section>
  )
}
