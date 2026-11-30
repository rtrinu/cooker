// Cooker's finder, ported from backend/recipes/finder.py and matching.py.
// Same tokens, same stopwords, same plural folding, same ranking:
// fewest to buy, then the larger share covered, then name.
const STOPWORDS = new Set(('fresh frozen canned dried raw cooked prepared chopped diced sliced minced shredded peeled cored ' +
  'cubed grated crushed halved quartered rinsed drained seeded trimmed patted thawed softened melted ' +
  'and or with without of the a an plus for to in on into cut bite size strip strips floret florets leaf leaves ' +
  'optional finely coarsely thinly roughly well lightly about into large small medium big little ripe cold hot ' +
  'warm sweet sour young old heaping level scant packed sifted beaten divided separated room temperature').split(' '))

function singular(t) {
  if (t.length <= 3 || /(ss|us|is)$/.test(t)) return t
  if (t.endsWith('ies') && t.length > 4) return t.slice(0, -3) + 'y'
  if (t.endsWith('oes')) return t.slice(0, -2)
  if (/(ches|shes|xes|zes)$/.test(t)) return t.slice(0, -2)
  if (t.endsWith('s')) return t.slice(0, -1)
  return t
}
function tokens(text) {
  return (String(text || '').toLowerCase().match(/[a-z0-9]+/g) || []).map(singular).filter((t) => !STOPWORDS.has(t))
}
function pantryTerms(list) {
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const display = String(raw).split(/\s+/).filter(Boolean).join(' ')
    const toks = new Set(tokens(display))
    if (!toks.size) continue
    const key = [...toks].sort().join(' ')
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ display, toks })
  }
  return out
}
// One direction only: every word of the label must be in the ingredient, so
// "oil" finds "olive oil" but "soy sauce" no longer finds "sweet and sour
// sauce" (whose only kept word is "sauce"). The app's finder also allows
// the reverse; see the design log.
// A product made from the food is not the food: "garlic" doesn't give you
// garlic powder, "chicken" doesn't give you chicken broth.
const PRODUCTS = new Set('broth stock soup base powder juice concentrate seasoning sauce vinegar paste chip zest granulated salsa dressing'.split(' '))
function touch(term, line) {
  if (!term.size || !line.size) return false
  for (const t of term) if (!line.has(t)) return false
  for (const t of line) if (PRODUCTS.has(t) && !term.has(t)) return false
  return true
}
function findRecipes(recipes, pantry) {
  const terms = pantryTerms(pantry)
  if (!terms.length) return { hits: [], unmatched: [] }
  const used = new Set()
  const hits = []
  for (const r of recipes) {
    const have = []
    const need = []
    const matched = []
    for (const line of r.lines) {
      const lt = line.ts || (line.ts = new Set(line.t))
      let by = null
      for (const term of terms) {
        if (touch(term.toks, lt)) {
          by = by || term.display
          used.add(term.display)
          if (!matched.includes(term.display)) matched.push(term.display)
        }
      }
      if (by) have.push({ ...line, by }); else need.push(line)
    }
    if (have.length) hits.push({ r, have, need, matched, toBuy: need.length, cover: have.length / r.lines.length })
  }
  hits.sort((a, b) => a.toBuy - b.toBuy || b.cover - a.cover || a.r.name.toLowerCase().localeCompare(b.r.name.toLowerCase()))
  return { hits, unmatched: terms.map((t) => t.display).filter((d) => !used.has(d)) }
}
