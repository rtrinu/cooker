import type { Nutrition } from '../api/client'
import {
  confidencePercent,
  formatWeight,
  isPartialNutrition,
  nutrientsPer100g,
} from '../lib/nutrition'

const MACROS = [
  ['Calories', 'kcal', 'kcal'],
  ['Protein', 'protein_g', 'g'],
  ['Carbs', 'carbs_g', 'g'],
  ['Fat', 'fat_g', 'g'],
  ['Fiber', 'fiber_g', 'g'],
] as const

const formatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

const per100gFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
})

function format(value: number) {
  return formatter.format(Math.round(value))
}

function formatPer100g(value: number, field: string) {
  return field === 'kcal' ? format(value) : per100gFormatter.format(value)
}

// The printed nutrition label: set on paper, figures in the serif, the
// working underneath in the printer's type.
export default function NutritionFacts({
  nutrition,
  servings,
}: {
  nutrition: Nutrition
  servings?: number | null
}) {
  const totalLabel = servings
    ? `Whole recipe (${servings} ${servings === 1 ? 'serving' : 'servings'})`
    : 'Whole recipe'
  const partial = isPartialNutrition(nutrition)
  const per100g = nutrientsPer100g(nutrition, servings)
  const confidence = confidencePercent(nutrition)
  const weight = formatWeight(nutrition.weight_g)
  const hasMeasure = nutrition.method === 'computed' && nutrition.lines_total > 0

  return (
    <>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          Nutrition per serving and for the whole recipe
        </caption>
        <thead>
          <tr className="border-b-[6px] border-print font-print text-[0.75rem] font-bold uppercase tracking-wide">
            <th scope="col" className="pb-2 font-bold">
              <span className="sr-only">Nutrient</span>
            </th>
            <th scope="col" className="pb-2 text-right font-bold">
              Per serving
            </th>
            <th scope="col" className="pb-2 pl-3 text-right font-bold">
              {totalLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {MACROS.map(([name, field, suffix], index) => {
            const big = index === 0
            const size = big ? 'text-[1.75rem]' : 'text-lead'
            return (
              <tr
                key={name}
                className={`border-b ${big ? 'border-b-[3px] border-print' : 'border-rule'}`}
              >
                <th
                  scope="row"
                  className={`py-2.5 pr-3 text-left font-print font-bold uppercase ${
                    big ? 'text-small' : 'text-[0.8125rem]'
                  }`}
                >
                  {name}
                </th>
                <td
                  className={`py-2.5 text-right font-serif font-semibold tabular-nums ${size} ${
                    servings ? '' : 'text-print-soft'
                  }`}
                >
                  {servings ? (
                    <>
                      {partial ? '≥ ' : ''}
                      {format(nutrition[field])}
                      <span className="ml-1 font-print text-[0.75rem] font-normal">
                        {suffix}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td
                  className={`py-2.5 pl-3 text-right font-serif font-semibold tabular-nums ${size}`}
                >
                  {partial ? '≥ ' : ''}
                  {/* Without a serving count the panel is the whole recipe. */}
                  {format(nutrition[field] * (servings || 1))}
                  <span className="ml-1 font-print text-[0.75rem] font-normal">
                    {suffix}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {per100g && (
        <div className="mt-5">
          <p className="font-print text-[0.75rem] font-bold uppercase tracking-wide">
            Per 100 g of measured ingredients
          </p>
          <dl className="mt-2 grid grid-cols-5 gap-px bg-rule">
            {MACROS.map(([name, field, suffix]) => (
              <div key={name} className="bg-paper-shade px-2 py-2">
                <dt className="font-print text-[0.6875rem] uppercase">
                  {name}
                </dt>
                <dd className="font-serif text-[1.125rem] font-semibold tabular-nums">
                  {formatPer100g(per100g[field], field)}
                  <span className="ml-0.5 font-print text-[0.6875rem] font-normal">
                    {suffix}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {(hasMeasure || weight || confidence !== null) && (
        <dl className="mt-5 flex flex-wrap gap-x-5 gap-y-1 border-t-2 border-dashed border-print pt-3 font-print text-[0.8125rem]">
          {hasMeasure && (
            <div className="flex items-baseline gap-1.5">
              <dt className="uppercase">Ingredients</dt>
              <dd className="font-bold tabular-nums">
                {nutrition.lines_used}/{nutrition.lines_total}
              </dd>
            </div>
          )}
          {weight && (
            <div className="flex items-baseline gap-1.5">
              <dt className="uppercase">Measured weight</dt>
              <dd className="font-bold tabular-nums">{weight}</dd>
            </div>
          )}
          {confidence !== null && (
            <div className="flex items-baseline gap-1.5">
              <dt className="uppercase">Confidence</dt>
              <dd className="font-bold tabular-nums">{confidence}%</dd>
            </div>
          )}
        </dl>
      )}
    </>
  )
}
