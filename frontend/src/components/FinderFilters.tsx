import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { SetURLSearchParams } from 'react-router-dom'
import { getStats } from '../api/client'
import { DIETS, ESTIMATE_NOTE, parseDiets, toggleDiet } from '../lib/diet'
import { taxonomyLabel } from '../lib/labels'
import { isNarrowed, readRange, writeRange } from '../lib/range'
import RangeSlider, { type RangeValue } from './RangeSlider'

// Whole-recipe totals: few recipes say how many they serve. The top of each
// scale means no limit.
export const FINDER_KCAL = { min: 0, max: 5000, step: 100 }
export const FINDER_PROTEIN = { min: 0, max: 200, step: 5 }

/** URL keys the finder's filters use; a new pantry search keeps them. */
export const FILTER_KEYS = [
  'diet',
  'cuisine',
  'kcal_min',
  'kcal_max',
  'protein_min',
  'protein_max',
] as const

/** The finder API's filter arguments, read from the URL. */
export function finderFilters(params: URLSearchParams) {
  const [kcalMin, kcalMax] = readRange(params, 'kcal_min', 'kcal_max', FINDER_KCAL)
  const [proteinMin, proteinMax] = readRange(
    params,
    'protein_min',
    'protein_max',
    FINDER_PROTEIN,
  )
  return {
    diet: parseDiets(params.get('diet')).join(',') || undefined,
    cuisine: params.get('cuisine') || undefined,
    kcalMin: kcalMin > FINDER_KCAL.min ? kcalMin : undefined,
    kcalMax: kcalMax < FINDER_KCAL.max ? kcalMax : undefined,
    proteinMin: proteinMin > FINDER_PROTEIN.min ? proteinMin : undefined,
    proteinMax: proteinMax < FINDER_PROTEIN.max ? proteinMax : undefined,
  }
}

export function activeFilterCount(params: URLSearchParams) {
  const filters = finderFilters(params)
  return (
    parseDiets(params.get('diet')).length +
    (filters.cuisine ? 1 : 0) +
    (filters.kcalMin !== undefined || filters.kcalMax !== undefined ? 1 : 0) +
    (filters.proteinMin !== undefined || filters.proteinMax !== undefined ? 1 : 0)
  )
}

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
  const cuisine = params.get('cuisine') ?? ''

  const [kcalRange, setKcalRange] = useState<RangeValue>(() =>
    readRange(params, 'kcal_min', 'kcal_max', FINDER_KCAL),
  )
  const [proteinRange, setProteinRange] = useState<RangeValue>(() =>
    readRange(params, 'protein_min', 'protein_max', FINDER_PROTEIN),
  )

  // Follow the URL when it changes from outside (Back, Clear).
  const urlRanges = [
    params.get('kcal_min'),
    params.get('kcal_max'),
    params.get('protein_min'),
    params.get('protein_max'),
  ].join('|')
  useEffect(() => {
    setKcalRange(readRange(params, 'kcal_min', 'kcal_max', FINDER_KCAL))
    setProteinRange(readRange(params, 'protein_min', 'protein_max', FINDER_PROTEIN))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlRanges])

  // Push slider movements into the URL after a short pause, so dragging does
  // not rank the whole archive on every step.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(params)
      writeRange(next, 'kcal_min', 'kcal_max', kcalRange, FINDER_KCAL)
      writeRange(next, 'protein_min', 'protein_max', proteinRange, FINDER_PROTEIN)
      if (next.toString() !== params.toString()) {
        next.delete('page')
        setParams(next, { replace: true })
      }
    }, 300)
    return () => window.clearTimeout(timeout)
  }, [kcalRange, proteinRange, params, setParams])

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    writeRange(next, 'kcal_min', 'kcal_max', kcalRange, FINDER_KCAL)
    writeRange(next, 'protein_min', 'protein_max', proteinRange, FINDER_PROTEIN)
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
    setKcalRange([FINDER_KCAL.min, FINDER_KCAL.max])
    setProteinRange([FINDER_PROTEIN.min, FINDER_PROTEIN.max])
    setParams(next)
  }

  const narrowed =
    count > 0 ||
    isNarrowed(kcalRange, FINDER_KCAL) ||
    isNarrowed(proteinRange, FINDER_PROTEIN)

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
        {narrowed && (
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
            <p className="mt-4 text-small text-print-soft">{ESTIMATE_NOTE}</p>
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
              {stats.data?.cuisines.map((item) => (
                <option key={item.cuisine} value={item.cuisine}>
                  {taxonomyLabel(item.cuisine)} ({item.count})
                </option>
              ))}
            </select>
            <p className="mt-3 text-small text-print-soft">
              Only recipes filed under a cuisine have one, so choosing a
              cuisine leaves most recipes out.
            </p>
          </div>

          <div className="md:col-span-2">
            <p className="dots text-[0.9375rem]">Nutrition for the whole recipe</p>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <RangeSlider
                label="Calories"
                min={FINDER_KCAL.min}
                max={FINDER_KCAL.max}
                step={FINDER_KCAL.step}
                unit="kcal"
                value={kcalRange}
                onChange={setKcalRange}
              />
              <RangeSlider
                label="Protein"
                min={FINDER_PROTEIN.min}
                max={FINDER_PROTEIN.max}
                step={FINDER_PROTEIN.step}
                unit="g"
                value={proteinRange}
                onChange={setProteinRange}
              />
            </div>
            <p className="mt-4 text-small text-print-soft">
              Most recipes don’t say how many they serve, so these are for the
              whole dish. Recipes with no nutrition data are left out once a
              range is narrowed.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
