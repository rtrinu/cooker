import { useEffect, useState } from 'react'
import type { SetURLSearchParams } from 'react-router-dom'
import { BASES, BOUNDS, readBasis, type Basis } from '../lib/nutritionBasis'
import { readRange, writeRange } from '../lib/range'
import RangeSlider, { type RangeValue } from './RangeSlider'

// Calorie and protein sliders on a whole-recipe or per-100 g basis, kept in
// the URL. Slider moves reach the URL after a short pause, so dragging does
// not send a request on every step.
export default function NutritionRanges({
  params,
  setParams,
}: {
  params: URLSearchParams
  setParams: SetURLSearchParams
}) {
  const basis = readBasis(params)
  const bounds = BOUNDS[basis]
  const read = (): [RangeValue, RangeValue] => [
    readRange(params, 'kcal_min', 'kcal_max', bounds.kcal),
    readRange(params, 'protein_min', 'protein_max', bounds.protein),
  ]
  const [kcalRange, setKcalRange] = useState<RangeValue>(() => read()[0])
  const [proteinRange, setProteinRange] = useState<RangeValue>(() => read()[1])

  // Follow the URL when it changes from elsewhere (Back, Clear filters).
  const signature = [
    basis,
    params.get('kcal_min'),
    params.get('kcal_max'),
    params.get('protein_min'),
    params.get('protein_max'),
  ].join('|')
  const [synced, setSynced] = useState(signature)
  if (signature !== synced) {
    setSynced(signature)
    const [kcal, protein] = read()
    setKcalRange(kcal)
    setProteinRange(protein)
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(params)
      writeRange(next, 'kcal_min', 'kcal_max', kcalRange, bounds.kcal)
      writeRange(next, 'protein_min', 'protein_max', proteinRange, bounds.protein)
      if (next.toString() !== params.toString()) {
        next.delete('page')
        setParams(next, { replace: true })
      }
    }, 300)
    return () => window.clearTimeout(timeout)
  }, [kcalRange, proteinRange, params, setParams, bounds])

  // The scales differ, so a new basis starts with no limits.
  function chooseBasis(next: Basis) {
    if (next === basis) return
    const updated = new URLSearchParams(params)
    for (const key of ['kcal_min', 'kcal_max', 'protein_min', 'protein_max']) {
      updated.delete(key)
    }
    if (next === 'per100g') {
      updated.delete('basis')
    } else {
      updated.set('basis', next)
    }
    updated.delete('page')
    setParams(updated)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="dots text-[0.9375rem]">Nutrition</p>
        <div role="group" aria-label="Nutrition basis" className="flex gap-2">
          {BASES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={basis === item.value}
              onClick={() => chooseBasis(item.value)}
              className="print-toggle"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <RangeSlider
          label={basis === 'per100g' ? 'Calories per 100 g' : 'Calories, whole recipe'}
          min={bounds.kcal.min}
          max={bounds.kcal.max}
          step={bounds.kcal.step}
          unit="kcal"
          value={kcalRange}
          onChange={setKcalRange}
        />
        <RangeSlider
          label={basis === 'per100g' ? 'Protein per 100 g' : 'Protein, whole recipe'}
          min={bounds.protein.min}
          max={bounds.protein.max}
          step={bounds.protein.step}
          unit="g"
          value={proteinRange}
          onChange={setProteinRange}
        />
      </div>
      <p className="mt-4 text-small text-print-soft">
        {basis === 'per100g'
          ? 'Per 100 g compares light and rich dishes whatever the batch size.'
          : 'For the whole dish, since most recipes don’t say how many they serve. A recipe whose ingredients weren’t all measured is kept while it could still pass.'}
      </p>
    </div>
  )
}
