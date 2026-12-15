import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  containsLabel,
  dietLabel,
  parseDiets,
  toggleDiet,
} from '../src/lib/diet.ts'

test('parseDiets keeps known tags in display order and drops the rest', () => {
  assert.deepEqual(parseDiets('gluten-free, vegan,kosher,,vegan'), [
    'vegan',
    'gluten-free',
  ])
  assert.deepEqual(parseDiets(null), [])
})

test('toggleDiet adds and removes one tag', () => {
  assert.equal(toggleDiet([], 'vegan'), 'vegan')
  assert.equal(toggleDiet(['gluten-free'], 'vegan'), 'vegan,gluten-free')
  assert.equal(toggleDiet(['vegan', 'gluten-free'], 'vegan'), 'gluten-free')
  assert.equal(toggleDiet(['vegan'], 'vegan'), '')
})

test('labels read naturally and fall back for unknown values', () => {
  assert.equal(dietLabel('dairy-free'), 'Dairy-free')
  assert.equal(containsLabel('pork'), 'Contains pork')
  assert.equal(containsLabel('eggs'), 'Contains eggs')
})
