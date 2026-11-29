import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { FinderRecipe } from '../../api/client'
import { pantryName } from '../../lib/pantry'
import { recipeHref } from './matches'
import { stagger } from './motion'

// Recipe and ingredient names as a cookbook would print them: no bracketed
// notes ("Breton Crêpes (Breton Galettes)" reads "Breton Crêpes").
function clean(name: string) {
  return name.replace(/\s*\([^)]*\)/g, '').trim()
}

function toBuy(hit: FinderRecipe) {
  const count = hit.missing.length
  return count === 0 ? 'nothing to buy' : `${count} to buy`
}

// A pencil ring drawn around the open pill (straight-ahead action).
function PencilRing() {
  return (
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -left-2.5 -top-1.5 h-[calc(100%+0.75rem)] w-[calc(100%+1.25rem)] overflow-visible text-accent"
    >
      <path
        d="M52 3C24 2 3 9 3 21s22 17 48 16c27-1 46-8 46-18S78 3 47 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        pathLength={1}
        className="home-draw"
      />
    </svg>
  )
}

// A small tick in the same pencil as the larder checklist.
function SmallTick({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 shrink-0 overflow-visible"
    >
      <path
        d="M3 13.5c2.2 1.4 4 3.3 5.4 5.6C11.6 12 15.6 7.1 21.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        pathLength={1}
        className="home-draw"
        style={{
          animationDelay: `calc((${index} * 55ms + 300ms) * var(--motion-time, 1))`,
        }}
      />
    </svg>
  )
}

// Matches as pills, closest first. Opening one lays out its ingredients,
// ticked where the pantry has them, each bouncing in a beat after the last.
export default function RecipePills({ items }: { items: FinderRecipe[] }) {
  const [openId, setOpenId] = useState<number | null>(null)
  const open = items.find((hit) => hit.recipe.id === openId)

  return (
    <div>
      <ul className="flex flex-wrap gap-x-3 gap-y-3">
        {items.map((hit, index) => {
          const isOpen = hit.recipe.id === openId
          return (
            <li
              key={hit.recipe.id}
              className="home-rise"
              style={stagger(index)}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : hit.recipe.id)}
                className={`relative inline-flex min-h-11 max-w-full items-baseline gap-2.5 rounded-full border px-4 py-2 text-left font-display text-lead text-ink transition-colors ${
                  isOpen
                    ? 'border-transparent'
                    : 'border-ink/25 hover:border-ink/60'
                }`}
              >
                {isOpen && <PencilRing />}
                <span className="truncate">{clean(hit.recipe.name)}</span>
                <span className="shrink-0 text-body italic text-accent">
                  {toBuy(hit)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {open && <RecipeIngredients key={open.recipe.id} hit={open} />}
    </div>
  )
}

function RecipeIngredients({ hit }: { hit: FinderRecipe }) {
  const rows = [
    ...hit.matched.map((name) => ({ name, have: true })),
    ...hit.missing.map((name) => ({
      name: clean(pantryName(name)),
      have: false,
    })),
  ]
  return (
    <div className="mt-7 border-t border-ink/20 pt-6">
      <ul
        aria-label={`${clean(hit.recipe.name)} ingredients`}
        className="flex flex-wrap gap-x-5 gap-y-3"
      >
        {rows.map((row, index) => (
          <li
            key={`${row.name}-${index}`}
            title={row.name}
            className={`home-bounce inline-flex max-w-[22ch] items-center gap-2 font-display text-[1.125rem] ${
              row.have ? 'text-accent' : 'text-ink'
            }`}
            style={stagger(index)}
          >
            {row.have ? (
              <SmallTick index={index} />
            ) : (
              <span aria-hidden="true" className="text-accent">
                +
              </span>
            )}
            <span
              className={`capitalize-first truncate ${
                row.have ? '' : 'border-b border-dashed border-ink/40'
              }`}
            >
              {row.name}
            </span>
            <span className="sr-only">{row.have ? '(have)' : '(need)'}</span>
          </li>
        ))}
      </ul>
      <Link
        to={recipeHref(hit)}
        className="mt-6 inline-flex min-h-11 items-center font-display text-lead italic text-accent underline decoration-1 underline-offset-4 hover:decoration-2"
      >
        Open {clean(hit.recipe.name)} →
      </Link>
    </div>
  )
}
