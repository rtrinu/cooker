import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byFewestToBuy, ctaText, decidingRule, finderHref, pickDemo, tieRules } from '../src/landing/rules.ts'

test('finder link carries labels and mode', () => {
  assert.equal(finderHref([], 'any'), '/finder')
  assert.equal(finderHref(['olive oil', 'garlic'], 'any'), '/finder?ingredients=olive%20oil%2C%20garlic')
  assert.equal(finderHref(['salt'], 'most'), '/finder?ingredients=salt&mode=most')
  assert.equal(finderHref(['mac & cheese', 'jalapeño'], 'any'), '/finder?ingredients=' + encodeURIComponent('mac & cheese, jalapeño'))
})

test('button copy follows the count', () => {
  assert.equal(ctaText(28), 'See all recipes, ranked for my kitchen →')
  assert.equal(ctaText(0), 'Open the Finder →')
})

test('tie rules change with the tab', () => {
  assert.deepEqual(tieRules('any'), ['fewest to buy goes first', 'tied: more of it already yours', 'still tied: A to Z'])
  assert.equal(tieRules('most')[0], 'uses the most of your labels goes first')
})

const item = (slug: string, toBuy: number, used: number, total: number, name = slug) => ({ slug, name, toBuy, used, total, coverage: used / total })

test('demo keeps finder order and appends unmatched examples last', () => {
  const ex = [{ slug: 'a', name: 'A', total: 5 }, { slug: 'b', name: 'B', total: 4 }, { slug: 'c', name: 'C', total: 3 }]
  const out = pickDemo([item('b', 1, 3, 4), item('x', 0, 2, 2), item('a', 2, 3, 5)], ex)
  assert.deepEqual(out.map((d) => d.slug), ['b', 'a', 'c'])
  assert.deepEqual(out[2], { slug: 'c', name: 'C', toBuy: 3, used: 0, total: 3, coverage: 0 })
})

test('the deciding rule names why a ticket is ahead', () => {
  assert.equal(decidingRule(item('a', 1, 2, 3), item('b', 2, 2, 4), 'any'), 0)
  assert.equal(decidingRule(item('a', 2, 3, 5), item('b', 2, 2, 4), 'any'), 1)
  assert.equal(decidingRule(item('a', 2, 2, 4, 'Apple'), item('b', 2, 2, 4, 'Bean'), 'any'), 2)
  assert.equal(decidingRule(item('a', 4, 5, 9), item('b', 1, 3, 4), 'most'), 0)
  assert.equal(decidingRule(item('a', 1, 3, 4), item('b', 2, 3, 5), 'most'), 1)
})

test('the demo script is four recipes and ends on a label, not a tab switch', async () => {
  const { DEMO } = await import('../src/landing/rules.ts')
  assert.equal(DEMO.slugs.length, 4)
  assert.ok(DEMO.start.length > 0)
  const last = DEMO.script[DEMO.script.length - 1]
  assert.ok(last.add || last.drop, 'last step must change the kitchen')
  assert.ok(DEMO.script.some((s) => s.mode === 'most'), 'the loop shows Most once')
})

test('the demo script peels a label off before it ends', async () => {
  const { DEMO } = await import('../src/landing/rules.ts')
  assert.ok(DEMO.script.some((s) => s.drop), 'one label comes down')
  assert.ok(DEMO.script.findIndex((s) => s.drop) > DEMO.script.findIndex((s) => s.add), 'after a label goes up')
})

test('rail puts the fewest labels to buy first and keeps finder order on ties', () => {
  // The finder counts distinct ingredients; the rail counts labels, and
  // "salt and pepper" is one ingredient but two labels.
  const hits = [{ slug: 'a', toBuy: 3 }, { slug: 'b', toBuy: 2 }, { slug: 'c', toBuy: 3 }, { slug: 'd', toBuy: 2 }]
  assert.deepEqual(byFewestToBuy(hits).map((h) => h.slug), ['b', 'd', 'a', 'c'])
  assert.deepEqual(hits.map((h) => h.slug), ['a', 'b', 'c', 'd'])
})
