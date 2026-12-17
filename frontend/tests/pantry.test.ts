import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  currentTerm,
  ghostFor,
  pantryName,
  suggestionNames,
  termsTouch,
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

test('ghost continues a name the term starts', () => {
  assert.deepEqual(ghostFor('BROC', ['Broccoli', 'Broccoli Pieces']), {
    kind: 'continue',
    name: 'Broccoli',
    rest: 'coli',
  })
})

test('ghost replaces a corrected typo', () => {
  assert.deepEqual(ghostFor('brocoli', ['Broccoli']), {
    kind: 'replace',
    name: 'Broccoli',
  })
})

test('no ghost when names only contain the term', () => {
  assert.equal(ghostFor('flour', ['Cornflour', 'Oat flour']), null)
})

test('no ghost for an empty term, a finished name or no names', () => {
  assert.equal(ghostFor('', ['Broccoli']), null)
  assert.equal(ghostFor('broccoli', ['Broccoli']), null)
  assert.equal(ghostFor('brocoli', []), null)
})

test('pantry names never pick a descriptor part', () => {
  assert.equal(pantryName('Broccoli, frozen', 'fro'), 'Broccoli')
  assert.equal(pantryName('Broccoli, raw', 'ra'), 'Broccoli')
  assert.equal(pantryName('Spices, oregano, dried', 'dri'), 'Spices')
})

test('pantry names prefer a part with a word starting the term', () => {
  assert.equal(pantryName('Oil, olive, salad or cooking', 'oli'), 'olive')
  assert.equal(pantryName('Cheese, cheddar, sharp', 'ched'), 'cheddar')
})

test('a compound food is not the food it names', () => {
  assert.equal(termsTouch('butter', 'peanut butter cups'), false)
  assert.equal(termsTouch('peanut butter', 'butter'), false)
  assert.equal(termsTouch('milk', 'coconut milk'), false)
  assert.equal(termsTouch('cream', 'cream of tartar'), false)
  assert.equal(termsTouch('cheese', 'cream cheese'), false)
  assert.equal(termsTouch('butter', 'unsalted butter'), true)
  assert.equal(termsTouch('peanut butter', 'creamy peanut butter'), true)
})
