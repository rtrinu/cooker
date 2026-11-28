import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  currentTerm,
  pantryName,
  suggestionNames,
} from '../src/lib/pantry.ts'

test('the current term is the text after the last comma', () => {
  assert.equal(currentTerm('eggs, brocoli'), 'brocoli')
  assert.equal(currentTerm('  flour  '), 'flour')
  assert.equal(currentTerm('eggs, milk,  '), '')
  assert.equal(currentTerm(''), '')
})

test('pantry names keep the comma part holding the typed term', () => {
  assert.equal(pantryName('Spices, oregano, dried', 'OREG'), 'oregano')
  assert.equal(pantryName('Cheese, cheddar, sharp', 'cheddar'), 'cheddar')
  assert.equal(pantryName('Broccoli, raw', 'broc'), 'Broccoli')
})

test('pantry names fall back to the first comma part', () => {
  assert.equal(pantryName('Broccoli, raw', 'brocoli'), 'Broccoli')
  assert.equal(pantryName('Pork, fresh, belly, raw'), 'Pork')
  assert.equal(pantryName('  Eggs '), 'Eggs')
  assert.equal(pantryName(', x'), 'x')
})

test('suggestion names are cleaned, unchosen, unique and capped', () => {
  assert.deepEqual(
    suggestionNames(
      [
        'Broccoli, raw',
        'broccoli, frozen',
        'Eggs',
        'Broccoli Pieces',
        ',',
        'A',
        'B',
        'C',
        'D',
        'E',
      ],
      new Set(['eggs']),
      'b',
    ),
    ['Broccoli', 'Broccoli Pieces', 'A', 'B', 'C', 'D'],
  )
})

test('pantry names drop a bracket the comma cut open', () => {
  assert.equal(
    pantryName('Broccoli (fresh best, frozen works too)', 'broc'),
    'Broccoli',
  )
  assert.equal(pantryName('Flour (almond)', 'flour'), 'Flour (almond)')
})
