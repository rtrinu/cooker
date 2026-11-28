import assert from 'node:assert/strict'
import { test } from 'node:test'
import { currentTerm } from '../src/lib/pantry.ts'

test('the current term is the text after the last comma', () => {
  assert.equal(currentTerm('eggs, brocoli'), 'brocoli')
  assert.equal(currentTerm('  flour  '), 'flour')
  assert.equal(currentTerm('eggs, milk,  '), '')
  assert.equal(currentTerm(''), '')
})
