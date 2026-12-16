import assert from 'node:assert/strict'
import test from 'node:test'
import { nameParts, plainName } from '../src/lib/recipeName.ts'

test('quoted nicknames become italic parts without their quotes', () => {
  assert.deepEqual(nameParts('"Spa"ctacular Frozen Grapes'), [
    { text: 'Spa', em: true },
    { text: 'ctacular Frozen Grapes', em: false },
  ])
  assert.deepEqual(nameParts("Flat Iron Steak Grilled to a 'Tea'"), [
    { text: 'Flat Iron Steak Grilled to a ', em: false },
    { text: 'Tea', em: true },
  ])
  assert.equal(plainName('"Fish" and Chips'), 'Fish and Chips')
})

test("apostrophes are not quotations", () => {
  assert.deepEqual(nameParts("Charleston Shrimp 'n' Gravy"), [{ text: "Charleston Shrimp 'n' Gravy", em: false }])
  assert.deepEqual(nameParts("'Nuff Said Maple Bacon Fudge"), [{ text: "'Nuff Said Maple Bacon Fudge", em: false }])
  assert.deepEqual(nameParts("Mom's Pie"), [{ text: "Mom's Pie", em: false }])
})
