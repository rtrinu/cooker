import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { FinderRecipe } from '../../api/client'
import { pantryName } from '../../lib/pantry'
import { recipeHref } from './matches'
import { stagger } from './motion'

// Matches as pills. Opening one lays out its ingredients, ticked where the
// pantry has them, each bouncing in a beat after the last.
export default function RecipePills({ items }: { items: FinderRecipe[] }) {
  const [openId, setOpenId] = useState<number | null>(null)
  const open = items.find((hit) => hit.recipe.id === openId)

  return (
    <div>
      <ul className="flex flex-wrap gap-2">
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
                className={`inline-flex min-h-11 items-baseline gap-2 rounded-full border px-4 py-2 text-left font-display text-lead transition-colors ${
                  isOpen
                    ? 'border-ink bg-field text-ink shadow-[inset_0_0_0_1px_var(--color-ink)]'
                    : 'border-ink/30 text-ink hover:border-ink'
                }`}
              >
                {hit.recipe.name}
                <span className="font-sans text-small tabular-nums opacity-70">
                  {hit.matched_ingredients}/{hit.total_ingredients}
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
      // Recipe notes in brackets are not part of the ingredient.
      name: pantryName(name).replace(/\s*\([^)]*\)/g, ''),
      have: false,
    })),
  ]
  return (
    <div className="mt-6 border-t border-ink/20 pt-6">
      <ul
        aria-label={`${hit.recipe.name} ingredients`}
        className="flex flex-wrap gap-2"
      >
        {rows.map((row, index) => (
          <li
            key={`${row.name}-${index}`}
            className={`home-bounce inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-body ${
              row.have
                ? 'bg-accent text-field'
                : 'border border-dashed border-ink/40 text-ink/80'
            }`}
            style={stagger(index)}
          >
            <span aria-hidden="true">{row.have ? '✓' : '+'}</span>
            <span className="capitalize-first">{row.name}</span>
            <span className="sr-only">{row.have ? '(have)' : '(need)'}</span>
          </li>
        ))}
      </ul>
      <Link
        to={recipeHref(hit)}
        className="mt-5 inline-flex min-h-11 items-center font-display text-lead italic text-accent underline decoration-1 underline-offset-4 hover:decoration-2"
      >
        Open {hit.recipe.name} →
      </Link>
    </div>
  )
}
