import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getPopularIngredients, type Ingredient } from '../api/client'
import { LabelSkeleton } from './DataState'
import { commonRank, groupRank, ingredientGroup } from '../lib/ingredients'
import { pantryName } from '../lib/pantry'

const NOISE = [
  ' and ',
  ' or ',
  ' each',
  ' with ',
  ' without ',
  ' to taste',
  ' as needed',
  ' for ',
  ' about ',
  ' into ',
  ' per ',
]

const JUNK = new Set([
  'st',
  'jar',
  'can',
  'tin',
  'packet',
  'package',
  'bunch',
  'sprig',
  'pinch',
  'dash',
  'handful',
  'each',
  'diced',
  'sliced',
  'minced',
  'chopped',
  'beaten',
  'shredded',
  'grated',
  'crushed',
  'peeled',
  'cored',
  'cubed',
  'halved',
  'quartered',
  'rinsed',
  'drained',
  'seeded',
  'trimmed',
  'whites',
  'pestle',
  'optional',
])

const PREP =
  /\b(divided|plus more|more|sifted|raw|cooked|chopped|diced|sliced|minced|shredded|grated|crushed|peeled|cored|cubed|halved|quartered|rinsed|drained|seeded|trimmed|beaten|optional|scalded|salted|unsalted|packed|softened|melted|chilled|warm|hot|cold|boiling|clarified|room temperature|to taste|for frying|for serving|as needed|enough to fry with|or)\b/

const NOTE =
  /\d|\b(optional|optionnal|to taste|to serve|for serving|for frying|to fry|any type|any kind|or more|plus more|divided|about|approx|approximately|packed|softened|melted|sifted|chopped|diced|sliced|minced|shredded|grated|beaten|raw|cooked|chilled|warm|hot|cold|room temperature|as needed|unsalted|salted|scalded|is|was|used|use|best|works|sight)\b/

// Keep meaningful parentheticals ("Flour (almond)", "Cheese (feta)") so they
// stay searchable; drop quantity and prep notes ("Egg (3)", "Oil (to fry)").
function stripNoteParens(name: string) {
  return name.replace(/\(([^)]*)\)/g, (match, inner: string) =>
    NOTE.test(inner.toLowerCase()) ? ' ' : match,
  )
}

// Collapse recipe-line variants ("Oil (to fry)", "Olive Oil, divided") to one
// pickable entry, while keeping genuinely different foods apart.
function keyName(name: string) {
  let base = stripNoteParens(name.toLowerCase())
  const parts = base.split(',')
  if (parts.length > 1 && PREP.test(parts.slice(1).join(' '))) {
    base = parts[0]
  }
  return base.replace(/\s+/g, ' ').trim()
}

function displayName(name: string) {
  const cleaned = stripNoteParens(name)
    .replace(/\s+/g, ' ')
    .replace(/[\s,;:-]+$/, '')
    .replace(/\b(and|or|with|plus)$/i, '')
    .replace(/[\s,;:-]+$/, '')
    .trim()
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

// Labels as they enter the pantry: one comma part each, chosen by the filter
// text, with repeats shown once.
function pantryLabels(items: { ingredient: Ingredient }[], q: string) {
  const labels = new Map<string, { id: number; name: string }>()
  for (const { ingredient } of items) {
    const name = pantryName(ingredient.name, q)
    const key = name.toLowerCase()
    if (name && !labels.has(key)) {
      labels.set(key, { id: ingredient.id, name })
    }
  }
  return [...labels.values()]
}

function isClean(name: string) {
  const lower = name.toLowerCase()
  return (
    /[a-z]/.test(lower) &&
    name.length >= 2 &&
    name.length <= 42 &&
    !JUNK.has(lower) &&
    !NOISE.some((marker) => lower.includes(marker))
  )
}

type PickItem = { ingredient: Ingredient; group: string }

type Props = {
  selected: Set<string>
  onToggle: (name: string) => void
  onClear: () => void
  onClose: () => void
}

// Shelf filters are printed toggles; ingredients are tape labels.
const shelfBase =
  'inline-flex min-h-11 min-w-11 items-center justify-center px-3 font-print text-[0.8125rem] font-bold uppercase tracking-wide transition-colors'
const shelfOff = 'text-print shadow-[inset_0_0_0_2px_var(--color-print)] hover:bg-print/10'
const shelfOn = 'bg-print text-paper'

export default function IngredientPicker({
  selected,
  onToggle,
  onClear,
  onClose,
}: Props) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('')
  const ingredients = useQuery({
    queryKey: ['ingredients', 'popular'],
    queryFn: getPopularIngredients,
    staleTime: 5 * 60_000,
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const all = useMemo<PickItem[]>(() => {
    const byKey = new Map<string, PickItem>()
    for (const ingredient of ingredients.data ?? []) {
      const raw = ingredient.name.trim()
      if (!isClean(raw)) {
        continue
      }
      const name = displayName(raw)
      if (!/[a-z]/i.test(name)) {
        continue
      }
      const key = keyName(name)
      if (!key) {
        continue
      }
      const existing = byKey.get(key)
      if (existing && existing.ingredient.name.length <= name.length) {
        continue
      }
      byKey.set(key, {
        ingredient: { ...ingredient, name },
        group: ingredientGroup(name, ingredient.category),
      })
    }
    // If a plainer entry exists ("Flour"), drop qualifier variants that only
    // repeat it ("Flour (basic wheat flour)"). Variants without a plain
    // counterpart stay, so "Flour (almond)" is still pickable.
    for (const key of [...byKey.keys()]) {
      const base = key.match(/^(.+?) \(.+\)$/)?.[1]
      if (base && byKey.has(base)) {
        byKey.delete(key)
      }
    }
    return [...byKey.values()].sort(
      (a, b) =>
        commonRank(a.ingredient.name) - commonRank(b.ingredient.name) ||
        a.ingredient.name.length - b.ingredient.name.length ||
        a.ingredient.name.localeCompare(b.ingredient.name),
    )
  }, [ingredients.data])

  const groups = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of all) {
      counts.set(item.group, (counts.get(item.group) ?? 0) + 1)
    }
    return [...counts.entries()].sort(
      (a, b) => groupRank(a[0]) - groupRank(b[0]) || b[1] - a[1],
    )
  }, [all])

  const filtered = useMemo(() => {
    const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const pool = group ? all.filter((item) => item.group === group) : all
    return tokens.length > 0
      ? pool.filter((item) => {
          const name = item.ingredient.name.toLowerCase()
          return tokens.every((token) => name.includes(token))
        })
      : pool
  }, [all, group, q])

  const visible = pantryLabels(filtered, q).slice(0, 160)
  const status = ingredients.isPending
    ? 'Loading ingredients…'
    : ingredients.isError
      ? 'Could not load the ingredient list. Type instead.'
      : `${filtered.length} ${filtered.length === 1 ? 'ingredient' : 'ingredients'}`

  return (
    <div
      id="ingredient-picker"
      role="group"
      aria-label="Browse ingredients"
      className="paper mt-5 max-w-4xl p-5 md:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="dots text-[0.9375rem]">
          Browse ingredients
          {selected.size > 0 ? ` · ${selected.size} selected` : ''}
        </p>
        <div className="flex items-center gap-4">
          {selected.size > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="print-link min-w-11 justify-center"
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="print-link min-w-11 justify-center"
          >
            Done
          </button>
        </div>
      </div>

      <label htmlFor="ingredient-picker-search" className="sr-only">
        Search ingredients
      </label>
      <input
        id="ingredient-picker-search"
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
          }
        }}
        placeholder="Search ingredients"
        autoFocus
        className="pad-field mt-4 text-body"
      />

      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
        <button
          type="button"
          aria-pressed={!group}
          onClick={() => setGroup('')}
          className={`${shelfBase} shrink-0 ${!group ? shelfOn : shelfOff}`}
        >
          All
        </button>
        {groups.map(([label, count]) => (
          <button
            key={label}
            type="button"
            aria-pressed={group === label}
            onClick={() => setGroup((current) => (current === label ? '' : label))}
            className={`${shelfBase} shrink-0 ${
              group === label ? shelfOn : shelfOff
            }`}
          >
            {label} ({count})
          </button>
        ))}
      </div>

      <p className="mt-5 font-print text-[0.8125rem] font-bold uppercase text-print-soft" aria-live="polite">
        {status}
      </p>

      {ingredients.isPending && <LabelSkeleton />}

      {ingredients.isError && (
        <button
          type="button"
          onClick={() => ingredients.refetch()}
          className="print-link mt-2"
        >
          Try again
        </button>
      )}

      {ingredients.data && filtered.length === 0 && (
        <p className="mt-3 text-body text-print-soft">
          Nothing matches that search.
        </p>
      )}

      {visible.length > 0 && (
        <ul className="-mx-1 mt-3 flex max-h-80 flex-wrap gap-x-2 gap-y-2.5 overflow-y-auto px-1 py-1">
          {visible.map(({ id, name }) => {
            const isSelected = selected.has(name.toLowerCase())
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggle(name)}
                  className="tape text-[1.1875rem]"
                >
                  {name}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {filtered.length > visible.length && (
        <p className="mt-3 text-small text-print-soft">
          Showing the first {visible.length}. Keep typing to narrow it.
        </p>
      )}
    </div>
  )
}
