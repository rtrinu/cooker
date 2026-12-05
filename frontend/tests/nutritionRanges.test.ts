import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kcalLabel, rangesLive, servingsText, spanText } from '../src/lib/nutritionRanges.ts'

const ranges = (status: string, serving: [number, number], dish: [number, number] = [serving[0] * 4, serving[1] * 4], servings: [number, number] = [4, 4], estimated = false) => ({
  live: true,
  status,
  dish: { kcal: dish, protein_g: [10, 10] },
  serving: { kcal: serving, protein_g: [10, 10] },
  servings,
  servings_estimated: estimated,
})

test('kcal label names how the figure was reached', () => {
  assert.equal(kcalLabel(ranges('calculated', [540, 540])), '540 kcal · calculated')
  assert.equal(kcalLabel(ranges('estimated', [480.4, 589.6])), '480–590 kcal · estimated')
  assert.equal(kcalLabel(ranges('insufficient', [0, 0])), 'not enough data')
  assert.equal(kcalLabel(ranges('estimated', [100, 120], [1900, 2400]), 'dish'), '1900–2400 kcal · estimated')
})

test('spans print one number when the ends round together', () => {
  assert.equal(spanText([12.2, 12.4], 'g'), '12 g')
  assert.equal(spanText([10, 14], 'g'), '10–14 g')
})

test('servings say when they are estimated', () => {
  assert.equal(servingsText(ranges('estimated', [1, 2], [1, 2], [3.4, 5.2], true)), '≈3–5 servings (estimated)')
  assert.equal(servingsText(ranges('calculated', [1, 1])), '4 servings')
})

test('ranges are live only when the API says so', () => {
  assert.equal(rangesLive(null), false)
  assert.equal(rangesLive({ ...ranges('calculated', [1, 1]), live: false }), false)
  assert.equal(rangesLive(ranges('calculated', [1, 1])), true)
})

test('homepage tickets say kcal a serving, or nothing until ranges are live', async () => {
  const { landingKcalText } = await import('../src/lib/nutritionRanges.ts')
  assert.equal(landingKcalText(null), null)
  assert.equal(landingKcalText({ ...ranges('estimated', [480, 590]), live: false }), null)
  assert.equal(landingKcalText(ranges('estimated', [480.4, 589.6])), '480–590 kcal a serving · estimated')
  assert.equal(landingKcalText(ranges('calculated', [540, 540])), '540 kcal a serving · calculated')
  assert.equal(landingKcalText(ranges('insufficient', [0, 0])), 'not enough data')
})

test('a per-serving figure from an estimated serving count says estimated', async () => {
  const { isEstimated } = await import('../src/lib/nutritionRanges.ts')
  const guessed = ranges('calculated', [300, 450], [1800, 1800], [4, 6], true)
  assert.equal(kcalLabel(guessed), '300–450 kcal · estimated')
  assert.equal(kcalLabel(guessed, 'dish'), '1800 kcal · calculated')
  assert.equal(isEstimated(guessed), true)
  assert.equal(isEstimated(ranges('calculated', [540, 540])), false)
})

test('homepage figures follow the ranges once live', async () => {
  const { landingFigures } = await import('../src/lib/nutritionRanges.ts')
  const old = { kcal: 312, protein_g: 9, carbs_g: 40, fat_g: 12, fiber_g: 3 }
  const off = landingFigures(old, { ...ranges('estimated', [480, 590]), live: false })
  assert.deepEqual([off.kcal, off.protein, off.rangeFacts], [312, 9, null])
  const live = landingFigures(old, ranges('estimated', [480.2, 589.6]))
  assert.deepEqual([live.kcal, live.protein, live.fiber], [null, null, null])
  assert.deepEqual(live.rangeFacts, { kcal: '480–590', protein: '10', carbs: '–', fat: '–', fiber: '–', label: 'estimated' })
  const none = landingFigures(old, ranges('insufficient', [0, 0]))
  assert.deepEqual([none.kcal, none.rangeFacts], [null, null])
})
