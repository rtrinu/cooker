import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Nutrition } from '../src/api/client.ts'
import { basisFigures } from '../src/lib/panel.ts'

const panel = (extra: Partial<Nutrition> = {}) =>
  ({
    kcal: 200,
    protein_g: 10,
    carbs_g: 20,
    fat_g: 8,
    fiber_g: 2,
    weight_g: 1600,
    method: 'computed',
    warnings: [],
    ...extra,
  }) as Nutrition

test('whole-recipe figures scale a per-serving panel back up', () => {
  const figures = basisFigures(panel(), 4, 'whole')
  assert.equal(figures?.values.kcal, 800)
  assert.equal(figures?.label, 'Whole recipe')
  assert.equal(figures?.mark, '')
  // no serving count: the panel is already the whole recipe
  assert.equal(basisFigures(panel(), null, 'whole')?.values.kcal, 200)
})

test('per 100 g divides the whole recipe by its weight', () => {
  const figures = basisFigures(panel(), 4, 'per100g')
  assert.equal(figures?.values.kcal, 50)
  assert.equal(figures?.label, 'Per 100 g')
  assert.equal(basisFigures(panel({ weight_g: 0 }), 4, 'per100g'), null)
})

test('a partly measured panel is a lower bound in all, an estimate per 100 g', () => {
  const partial = panel({ warnings: ['partial'] })
  assert.equal(basisFigures(partial, 1, 'whole')?.mark, '≥')
  assert.equal(basisFigures(partial, 1, 'per100g')?.mark, '~')
})
