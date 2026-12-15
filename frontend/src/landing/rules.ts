// Plain rules the homepage's kitchen pass shares with its tests: where the
// calls to action go and what they say, how the finder breaks ties (as in
// backend/recipes/finder.py), and how the mini rail's example is ranked.

export type Mode = 'any' | 'most'

export type DemoItem = {
  slug: string
  name: string
  toBuy: number
  used: number
  total: number
  coverage: number
  // What the example kitchen has for it and what it still needs, as labels.
  have?: string[]
  need?: string[]
}

export type DemoExample = { slug: string; name: string; total: number }

export function finderHref(labels: string[], mode: Mode) {
  if (!labels.length) return '/finder'
  const href = `/finder?ingredients=${encodeURIComponent(labels.join(', '))}`
  return mode === 'most' ? `${href}&mode=most` : href
}

export function ctaText(n: number) {
  return n > 0 ? 'See all recipes, ranked for my kitchen →' : 'Open the Finder →'
}

const RULES: Record<Mode, [string, string, string]> = {
  any: ['fewest to buy goes first', 'tied: more of it already yours', 'still tied: A to Z'],
  most: ['uses the most of your labels goes first', 'tied: fewest to buy', 'still tied: more of it already yours, then A to Z'],
}

export function tieRules(mode: Mode): [string, string, string] {
  return RULES[mode]
}

// The example recipes in the finder's order; any example the finder left
// out (it matched none of the labels) goes last with everything to buy.
export function pickDemo(items: DemoItem[], examples: DemoExample[]): DemoItem[] {
  const wanted = new Set(examples.map((e) => e.slug))
  const found = items.filter((i) => wanted.has(i.slug))
  const seen = new Set(found.map((i) => i.slug))
  const missing = examples
    .filter((e) => !seen.has(e.slug))
    .map((e) => ({ slug: e.slug, name: e.name, toBuy: e.total, used: 0, total: e.total, coverage: 0 }))
  return [...found, ...missing]
}

// The rail's order. The finder ranks by distinct ingredients to buy, but a
// ticket counts labels ("salt and pepper" is one ingredient, two labels), so
// the rail re-sorts by the figure it prints. The sort is stable: ties keep the
// finder's order, which already breaks them by coverage, then A to Z.
export function byFewestToBuy<T extends { toBuy: number }>(hits: T[]): T[] {
  return [...hits].sort((a, b) => a.toBuy - b.toBuy)
}

// Which of the three tie rules puts `a` ahead of `b`.
export function decidingRule(a: DemoItem, b: DemoItem, mode: Mode): 0 | 1 | 2 {
  if (mode === 'most') {
    if (a.used !== b.used) return 0
    if (a.toBuy !== b.toBuy) return 1
    return 2
  }
  if (a.toBuy !== b.toBuy) return 0
  if (a.coverage !== b.coverage) return 1
  return 2
}

export type DemoStep = { add?: string; drop?: string; mode?: Mode }

// The mini rail's example kitchen, checked against the finder: switching to
// Most puts Harvest Delight first (it uses 10 labels to the bake's 9), and
// adding the bake's last three ingredients takes it to 0 to buy (READY);
// on the way Rainbow Rice overtakes Chicken Curry Casserole, and peeling
// "sage" off costs Harvest Delight one more thing to buy.
export const DEMO: { slugs: string[]; start: string[]; script: DemoStep[] } = {
  slugs: ['central-valley-harvest-bake', 'harvest-delight', 'chicken-curry-casserole', 'rainbow-rice'],
  start: ['butternut squash', 'olive oil', 'red onions', 'black beans', 'oregano', 'applesauce', 'salt', 'lime juice', 'granola', 'green apples', 'carrots', 'sweet potatoes', 'thyme', 'sage'],
  script: [{ mode: 'most' }, { mode: 'any' }, { add: 'jalapeno pepper' }, { add: 'red bell pepper' }, { drop: 'sage' }, { add: 'red quinoa' }],
}
