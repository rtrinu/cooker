const STOPWORDS = new Set([
  'fresh',
  'frozen',
  'canned',
  'dried',
  'raw',
  'cooked',
  'prepared',
  'chopped',
  'diced',
  'sliced',
  'minced',
  'shredded',
  'peeled',
  'cored',
  'cubed',
  'grated',
  'crushed',
  'halved',
  'quartered',
  'rinsed',
  'drained',
  'seeded',
  'trimmed',
  'optional',
  'and',
  'or',
  'with',
  'without',
  'of',
  'the',
  'a',
  'an',
  'to',
  'in',
  'into',
  'large',
  'small',
  'medium',
  'cold',
  'hot',
  'warm',
  'sweet',
  'sour',
  'sifted',
  'beaten',
])

function singular(token: string) {
  if (token.length <= 3 || token.endsWith('ss') || token.endsWith('us')) {
    return token
  }
  if (token.endsWith('ies') && token.length > 4) {
    return `${token.slice(0, -3)}y`
  }
  if (token.endsWith('oes')) {
    return token.slice(0, -2)
  }
  if (token.endsWith('s')) {
    return token.slice(0, -1)
  }
  return token
}

function pantryTokens(text: string) {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
      .map(singular)
      .filter((token) => !STOPWORDS.has(token)),
  )
}

export function splitPantry(text: string) {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

// Words that turn a food into a different one: "peanut butter" is not butter
// and "coconut milk" is not milk. Keep in step with COMPOUNDS in
// backend/recipes/finder.py.
const COMPOUNDS: Record<string, string[]> = {
  butter: [
    'peanut',
    'nut',
    'apple',
    'cocoa',
    'shea',
    'sunflower',
    'almond',
    'cashew',
    'pumpkin',
    'bean',
    'lettuce',
    'coconut',
    'soy',
    'cookie',
    'pecan',
    'hazelnut',
    'pistachio',
    'walnut',
  ],
  milk: ['coconut', 'almond', 'soy', 'oat', 'rice', 'cashew', 'hemp'],
  cream: ['ice', 'tartar', 'coconut', 'cheese'],
  cheese: ['cream'],
}

function compoundApart(smaller: Set<string>, larger: Set<string>) {
  return [...smaller].some((token) =>
    (COMPOUNDS[token] ?? []).some(
      (word) => larger.has(word) && !smaller.has(word),
    ),
  )
}

export function termsTouch(term: string, ingredient: string) {
  const a = pantryTokens(term)
  const b = pantryTokens(ingredient)
  if (!a.size || !b.size) {
    return false
  }
  if ([...a].every((token) => b.has(token))) {
    return !compoundApart(a, b)
  }
  if ([...b].every((token) => a.has(token))) {
    return !compoundApart(b, a)
  }
  return false
}

// The term being typed: suggestions describe only the text after the last
// comma, since the earlier terms are already chosen.
export function currentTerm(text: string) {
  return text.slice(text.lastIndexOf(',') + 1).trim()
}

// The name an ingredient enters the pantry as: one comma part, never the
// whole USDA-style name and never a descriptor part ("raw", "frozen"). Prefer
// the part with a word starting what the user typed ("Spices, oregano, dried"
// + "oreg" gives "oregano"), then a part containing it, else the first part
// ("Broccoli, raw" gives "Broccoli").
export function pantryName(name: string, term = '') {
  const parts = name
    .split(',')
    // A comma inside brackets leaves an unclosed "(" on the part: drop it.
    .map((part) => part.replace(/\s*\([^)]*$/, '').trim())
    .filter(Boolean)
  const foods = parts.filter((part) => pantryTokens(part).size > 0)
  const pool = foods.length > 0 ? foods : parts
  const needle = term.trim().toLowerCase()
  const startsWord = (part: string) =>
    part
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .some((word) => word.startsWith(needle))
  const pick = needle
    ? (pool.find(startsWord) ??
      pool.find((part) => part.toLowerCase().includes(needle)))
    : undefined
  return pick ?? pool[0] ?? ''
}

// Suggestion names ready to show: pantry names for the typed term, without
// ones already chosen or repeated, at most six.
export function suggestionNames(
  names: string[],
  chosen: Set<string>,
  term = '',
) {
  const unique = new Map<string, string>()
  for (const name of names) {
    const clean = pantryName(name, term)
    const key = clean.toLowerCase()
    if (clean && !chosen.has(key) && !unique.has(key)) {
      unique.set(key, clean)
    }
  }
  return [...unique.values()].slice(0, 6)
}

export type Ghost =
  | { kind: 'continue'; name: string; rest: string }
  | { kind: 'replace'; name: string }

// What the pantry input previews for the term being typed: the rest of a name
// the term starts, or, for a corrected typo (no name contains the term), the
// top name as a replacement. A name that only contains the term ("flour" in
// "Cornflour") is a jump, not a completion, so it gets no ghost.
export function ghostFor(term: string, names: string[]): Ghost | null {
  const needle = term.toLowerCase()
  if (!needle || names.length === 0) {
    return null
  }
  const lower = names.map((name) => name.toLowerCase())
  const index = lower.findIndex(
    (name) => name.startsWith(needle) && name.length > needle.length,
  )
  if (index >= 0) {
    const name = names[index]
    return { kind: 'continue', name, rest: name.slice(term.length) }
  }
  return lower.some((name) => name.includes(needle))
    ? null
    : { kind: 'replace', name: names[0] }
}
