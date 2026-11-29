import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { FinderRecipe } from '../../../api/client'
import PantryForm from '../../../components/PantryForm'
import Sketch from './Sketches'
import { clean, recipeHref, toBuy } from '../matches'
import { scaled, stagger } from '../motion'
import RollingNumber from '../RollingNumber'
import { EXAMPLE, useCountUp, useMark, y, type Larder } from './hooks'

const TICK = 'M3 13.5c2.2 1.4 4 3.3 5.4 5.6C11.6 12 15.6 7.1 21.5 3.5'

// A tick that draws itself like a pencil stroke (straight-ahead action).
export function Tick({ className = 'size-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`overflow-visible text-accent ${className}`}
    >
      <path
        d={TICK}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        pathLength={1}
        className="home-draw"
      />
    </svg>
  )
}

// The box a tick lands in; pressed in when it changes (squash and stretch).
export function TickBox({ on }: { on: boolean }) {
  const mark = useMark()
  if (mark !== 'tick') {
    return null
  }
  return (
    <span
      key={String(on)}
      aria-hidden="true"
      className={`relative size-[1.25rem] shrink-0 border border-ink/55 ${on ? 'home-box' : ''}`}
    >
      {on && <Tick className="absolute -top-2.5 -left-1 size-8" />}
    </span>
  )
}

// A word that can be ringed or struck through in pencil.
export function Marked({
  on,
  children,
  tickAbove = false,
}: {
  on: boolean
  children: ReactNode
  // A pencil tick set over the word's end, for words in running text.
  tickAbove?: boolean
}) {
  const mark = useMark()
  return (
    <span className="mark-word">
      {children}
      {on && tickAbove && mark === 'tick' && (
        <Tick className="absolute -top-[0.7em] -right-[0.55em] size-[0.85em]" />
      )}
      {on && mark === 'ring' && (
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="mark-ring"
        >
          <path
            d="M54 4C25 2 3 9 3 21s23 17 49 16c27-1 45-8 45-18S77 4 46 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            className="home-draw"
          />
        </svg>
      )}
      {on && mark === 'strike' && (
        <svg
          viewBox="0 0 100 10"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="mark-strike"
        >
          <path
            d="M1 6C30 4 62 6.5 99 3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            className="home-draw"
          />
        </svg>
      )}
    </span>
  )
}

// One staple: a checkbox drawn in the book's own pencil.
export function Staple({
  name,
  larder,
  className = '',
  box = true,
  quiet = false,
  inline = false,
  children,
}: {
  name: string
  larder: Larder
  className?: string
  box?: boolean
  // The iteration shows the tick itself (a column, a stamp).
  quiet?: boolean
  // Set in running text: no box, no gap, no minimum height.
  inline?: boolean
  children?: ReactNode
}) {
  const on = larder.draft.has(name)
  const mark = useMark()
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={() => larder.draft.toggle(name)}
      className={`text-left ${inline ? 'inline' : `inline-flex min-h-11 items-center ${box ? 'gap-3' : ''}`} ${className}`}
    >
      {box && !inline && <TickBox on={on} />}
      <Marked on={on} tickAbove={inline}>
        {name}
      </Marked>
      {children}
      {!inline && !box && !quiet && on && mark === 'tick' && (
        <Tick className="ml-0.5 inline-block size-[0.8em] -translate-y-[0.35em] align-baseline" />
      )}
    </button>
  )
}

// The live number, dimmed while the next answer loads.
export function Count({
  larder,
  className = '',
  style,
}: {
  larder: Larder
  className?: string
  style?: CSSProperties
}) {
  const counting = useCountUp(larder.total)
  return (
    <span
      data-hero-count=""
      className={`inline-block transition-opacity ${larder.live.pending ? 'opacity-55' : ''} ${className}`}
      style={style}
    >
      {counting === null ? (
        <RollingNumber value={larder.total} />
      ) : (
        <span className="figures">{counting}</span>
      )}
    </span>
  )
}

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x']

// Matches as index entries: title, dotted leader, what is left to buy.
export function MatchEntries({
  items,
  numbering = 'none',
  className = '',
  rowClassName = 'py-2.5',
  figure = false,
}: {
  items: FinderRecipe[]
  numbering?: 'none' | 'roman' | 'arabic'
  className?: string
  rowClassName?: string
  // What is left to buy as a page number at the entry's size.
  figure?: boolean
}) {
  return (
    <ol className={className}>
      {items.map((hit, index) => (
        <li key={hit.recipe.id} className="home-rise" style={stagger(index)}>
          <Link
            to={recipeHref(hit)}
            className={`group flex [align-items:last_baseline] ${rowClassName}`}
          >
            {numbering !== 'none' && (
              <span className="w-[2.1em] shrink-0 self-start font-display italic text-accent [line-height:inherit]">
                {numbering === 'roman' ? `${ROMAN[index]}.` : index + 1}
              </span>
            )}
            <span className="min-w-0 font-display text-balance underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-accent">
              {clean(hit.recipe.name)}
            </span>
            <span aria-hidden="true" className="leader" />
            {figure ? (
              <span className="figures shrink-0 font-display text-accent">
                {hit.missing.length}
                <span className="sr-only"> to buy</span>
              </span>
            ) : (
              <span className="shrink-0 font-display text-body italic text-accent">
                {toBuy(hit)}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  )
}

// What the right page says before anything is ticked, and the staples the
// index has nothing for.
export function MatchNotes({
  larder,
  empty = 'Tick a few things. The recipes they open turn up here.',
}: {
  larder: Larder
  empty?: string
}) {
  const { live } = larder
  return (
    <>
      {!live.active && (
        <>
          <p className="max-w-sm font-display text-lead italic text-ink/80">
            {empty}
          </p>
          {larder.example.items.length > 0 && (
            <div className="mt-8">
              <p className="text-[0.6875rem] tracking-[0.18em] text-ink/60 uppercase">
                For example, {EXAMPLE.toLowerCase()} open
              </p>
              <MatchEntries
                items={larder.example.items.slice(0, 4)}
                className="mt-2 text-lead opacity-50"
                rowClassName="py-2 border-b border-ink/12"
              />
            </div>
          )}
        </>
      )}
      {live.unmatched.length > 0 && (
        <p className="mt-4 font-display text-body italic text-ink/70">
          No recipe in the book uses {live.unmatched.join(', ').toLowerCase()}{' '}
          yet.
        </p>
      )}
    </>
  )
}

const NOTES = [
  [
    'i.',
    'Write it down.',
    'What’s in the cupboard, in any order.',
    'list',
    'A list on a torn scrap, a pencil across it',
  ],
  [
    'ii.',
    'It reads the list.',
    'Plurals, spellings and aliases all count.',
    'book',
    'An open book with a ribbon marking the page',
  ],
  [
    'iii.',
    'It turns to the page.',
    'Closest recipe first, missing items named.',
    'pot',
    'A pot on the hob, steam rising',
  ],
] as const

// The three notes and the promise every iteration closes on.
export function LarderClose() {
  return (
    <>
      <section className="larder-y" style={y(6)}>
        <ol className="shell grid gap-14 border-t border-ink/20 pt-14 md:grid-cols-3 md:gap-10 lg:gap-16">
          {NOTES.map(([numeral, title, body, sketch, picture], index) => (
            <li key={title} className={index === 1 ? 'md:mt-[25%]' : ''}>
              <Sketch
                name={sketch}
                label={picture}
                ratio={index === 1 ? 'aspect-square' : 'aspect-[4/5]'}
              />
              <p className="mt-6 font-display text-title italic text-accent">
                {numeral}
              </p>
              <h2 className="mt-3 font-display text-title text-ink">{title}</h2>
              <p className="mt-3 max-w-[30ch] text-body text-muted-field">
                {body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="larder-y" style={y(4)}>
        <div className="shell">
          <h2
            className="font-display leading-[0.95]"
            style={scaled('--text-head')}
          >
            No accounts, no tracking,{' '}
            <em className="text-accent">no guesswork.</em>
          </h2>
          <p className="mt-6 max-w-2xl text-lead text-ink/75">
            Nutrition comes from the recipe or its ingredients, never from thin
            air. No panel means nobody measured it.
          </p>
        </div>
      </section>
    </>
  )
}

// A small tracked caption, the book's running head.
export function Caption({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p
      className={`text-[0.6875rem] tracking-[0.18em] text-ink/70 uppercase ${className}`}
    >
      {children}
    </p>
  )
}

// The pantry, typed. Ticking a staple rewrites it (the form remounts on seed).
export function PantryInput({ larder }: { larder: Larder }) {
  const { draft } = larder
  return (
    <PantryForm
      key={draft.seed.key}
      compact
      id="home-pantry"
      initialValue={draft.seed.value}
      onValueChange={draft.setPantry}
      onSubmit={draft.submit}
      minimal
    />
  )
}

// Phones fold the staples after nine, so the answer is not a screen away.
export function MoreStaples({ onMore }: { onMore: () => void }) {
  return (
    <button
      type="button"
      onClick={onMore}
      className="mt-3 inline-flex min-h-11 items-center font-display text-lead italic text-accent underline decoration-1 underline-offset-4 sm:hidden"
    >
      More staples
    </button>
  )
}
