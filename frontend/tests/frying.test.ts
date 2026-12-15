import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isFryingFat } from '../src/lib/frying.ts'

test('frying fat is told apart from oil that goes into the dish', () => {
  for (const line of [
    'vegetable oil for frying',
    'peanut oil for deep frying',
    'oil for frying, or as needed',
    'canola oil for deep-frying',
    'vegetable shortening for frying',
    'oil, for the fryer',
  ]) {
    assert.equal(isFryingFat(line), true, line)
  }
  for (const line of ['olive oil', 'vegetable oil', 'oil for brushing', 'fish for frying']) {
    assert.equal(isFryingFat(line), false, line)
  }
})
