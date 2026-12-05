import type { NutritionRanges, RecipeDetail } from '../api/client'
import { kcalLabel, servingsText, spanText } from '../lib/nutritionRanges'

const MACROS = [
  ['Calories', 'kcal', 'kcal'],
  ['Protein', 'protein_g', 'g'],
  ['Carbs', 'carbs_g', 'g'],
  ['Fat', 'fat_g', 'g'],
  ['Fiber', 'fiber_g', 'g'],
] as const

const STATE_WORDS: Record<string, string> = {
  calculated: 'calculated',
  estimated: 'estimated',
  negligible: 'negligible',
  blocked: 'no data',
}

function cell(r: NutritionRanges, basis: 'serving' | 'dish', field: string, unit: string) {
  const value = r[basis]?.[field]
  return value && value.length === 2 ? spanText([value[0], value[1]], unit) : '—'
}

// Nutrition as calculated or estimated ranges, with each ingredient's part
// in it. Shown in place of the single-figure panel once ranges are live.
export default function NutritionRangeFacts({
  ranges,
  lines,
}: {
  ranges: NutritionRanges
  lines: RecipeDetail['ingredients']
}) {
  if (ranges.status === 'insufficient') {
    return (
      <p className="mt-6 text-field/80">
        Not enough data: at least one ingredient has no reliable match or weight yet, so no
        figure is shown.
      </p>
    )
  }
  return (
    <>
      <p className="mt-6 font-display text-title text-heat">{kcalLabel(ranges)}</p>
      <p className="mt-1 text-small text-field/60">per serving · {servingsText(ranges)}</p>
      <table className="mt-6 w-full border-collapse text-left">
        <caption className="sr-only">Nutrition per serving and for the whole recipe</caption>
        <thead>
          <tr className="text-small text-field/60">
            <th scope="col" className="py-2 font-normal">Nutrient</th>
            <th scope="col" className="py-2 text-right font-normal">Per serving</th>
            <th scope="col" className="py-2 text-right font-normal">Whole recipe</th>
          </tr>
        </thead>
        <tbody>
          {MACROS.map(([label, field, unit]) => (
            <tr key={field} className="border-t border-field/15">
              <th scope="row" className="py-2 font-normal">{label}</th>
              <td className="py-2 text-right tabular-nums text-heat">{cell(ranges, 'serving', field, unit)}</td>
              <td className="py-2 text-right tabular-nums">{cell(ranges, 'dish', field, unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="mt-6">
        <summary className="cursor-pointer text-small text-field/80">How this was worked out</summary>
        <ul className="mt-3 space-y-1 text-small text-field/80">
          {lines.map((line) => (
            <li key={line.id}>
              {line.raw_text || line.ingredient.name}:{' '}
              <span className="text-heat">{STATE_WORDS[line.range_state ?? ''] ?? 'not ranged'}</span>
              {line.range_rule && line.range_rule !== 'measured' && line.range_rule !== 'negligible'
                ? ` (${line.range_rule})`
                : ''}
            </li>
          ))}
        </ul>
      </details>
    </>
  )
}
