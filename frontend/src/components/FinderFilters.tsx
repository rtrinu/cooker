import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { SetURLSearchParams } from 'react-router-dom'
import { getStats } from '../api/client'
import { ALLERGENS, parseAllergens, toggleAllergen } from '../lib/allergens'
import { DIETS, parseDiets, toggleDiet } from '../lib/diet'
import { parseMaxMins, READY_IN } from '../lib/time'
import { byLabel, taxonomyLabel } from '../lib/labels'
import { activeFilterCount, FILTER_KEYS } from '../lib/finderFilters'
import NutritionRanges from './NutritionRanges'

export default function FinderFilters({
  params,
  setParams,
}: {
  params: URLSearchParams
  setParams: SetURLSearchParams
}) {
  const count = activeFilterCount(params)
  const [open, setOpen] = useState(count > 0)
  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats, enabled: open })
  const diets = parseDiets(params.get('diet'))
  const freeFrom = parseAllergens(params.get('free_from'))
  const cuisine = params.get('cuisine') ?? ''
  const maxMins = parseMaxMins(params.get('max_mins'))

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    next.delete('page')
    setParams(next)
  }

  function clear() {
    const next = new URLSearchParams(params)
    for (const key of FILTER_KEYS) {
      next.delete(key)
    }
    next.delete('page')
    setParams(next)
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="finder-filters"
          onClick={() => setOpen((value) => !value)}
          className="ptab"
        >
          {open ? '− ' : '+ '}Filters{count > 0 ? ` (${count})` : ''}
        </button>
        {count > 0 && (
          <button type="button" onClick={clear} className="text-link text-small text-cream">
            Clear filters
          </button>
        )}
      </div>

      {open && (
        <div
          id="finder-filters"
          role="group"
          aria-label="Filters"
          className="paper mt-5 grid max-w-4xl gap-x-10 gap-y-7 p-5 md:grid-cols-2 md:p-7"
        >
          <fieldset>
            <legend className="dots float-left w-full text-[0.9375rem]">Diet</legend>
            <div className="clear-left flex flex-wrap gap-2 pt-4">
              {DIETS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={diets.includes(item.value)}
                  onClick={() => update('diet', toggleDiet(diets, item.value))}
                  className="print-toggle"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="md:col-span-2 md:row-start-2">
            <legend className="dots float-left w-full text-[0.9375rem]">Free from</legend>
            <div className="clear-left flex flex-wrap gap-2 pt-4">
              {ALLERGENS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={freeFrom.includes(item.value)}
                  onClick={() => update('free_from', toggleAllergen(freeFrom, item.value))}
                  className="print-toggle"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-small text-print-soft">
              Leaves out recipes whose ingredients name the allergen, and
              recipes whose ingredient list looks incomplete. Check labels.
            </p>
          </fieldset>

          <div>
            <label htmlFor="finder-cuisine" className="pad-label">
              Cuisine
            </label>
            <select
              id="finder-cuisine"
              value={cuisine}
              onChange={(event) => update('cuisine', event.target.value)}
              className="pad-field mt-2 text-body"
            >
              <option value="">Every cuisine</option>
              {byLabel(stats.data?.cuisines ?? [], (item) => item.cuisine).map((item) => (
                <option key={item.cuisine} value={item.cuisine}>
                  {taxonomyLabel(item.cuisine)} ({item.count})
                </option>
              ))}
            </select>
            <p className="mt-3 text-small text-print-soft">
              Only recipes filed under a cuisine have one, so choosing a
              cuisine leaves most recipes out.
            </p>
            <label htmlFor="finder-time" className="pad-label mt-6 block">
              Ready in
            </label>
            <select
              id="finder-time"
              value={maxMins ?? ''}
              onChange={(event) => update('max_mins', event.target.value)}
              className="pad-field mt-2 text-body"
            >
              <option value="">Any time</option>
              {READY_IN.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label} or less
                </option>
              ))}
            </select>
            <p className="mt-3 text-small text-print-soft">
              Estimated from each method, waiting included.
            </p>
          </div>

          <div className="md:col-span-2">
            <NutritionRanges params={params} setParams={setParams} />
            <p className="mt-2 text-small text-print-soft">
              Recipes with no nutrition data are left out once a range is
              narrowed.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
