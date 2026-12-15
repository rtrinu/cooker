import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  containsLabel,
  dietLabel,
  mayHaveRennet,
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

test('mayHaveRennet finds rennet-set cheeses only', () => {
  for (const line of ['grated Parmesan cheese', 'shredded mozzarella', 'crumbled feta', 'sharp Cheddar', 'Swiss cheese slices']) {
    assert.equal(mayHaveRennet(line), true, line)
  }
  for (const line of ['cream cheese, softened', 'ricotta', 'paneer, cubed', 'vegan cheddar shreds', 'cheesecloth', 'Swiss chard', 'mascarpone', 'butter']) {
    assert.equal(mayHaveRennet(line), false, line)
  }
})
