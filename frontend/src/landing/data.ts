// What the homepage's kitchen pass needs from the API, in the shapes its
// script draws from. Ranking is the app's own finder (the same endpoint the
// Finder page uses); recipe cards and steps come from the recipe endpoints.
import {
  getPopularIngredients,
  getFinder,
  getRecipeBySlug,
  getRecipes,
  getStats,
  type Nutrition,
  type RecipeList,
} from '../api/client'
import { incompleteNote } from '../lib/diet'
import { byFewestToBuy, DEMO, pickDemo, type DemoExample, type DemoItem, type Mode } from './rules'

export type LandingRecipe = {
  slug: string
  name: string
  serves: number | null
  size: string
  url: string
  license: string
  source: string
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
  // Some ingredient lines weren't measured, so the figures are a lower bound.
  partial: boolean
  // How the figures were reached, in words, or '' when there are none.
  measured: string
}

type Line = { n: string }

export type LandingHit = {
  r: LandingRecipe
  have: Line[]
  need: Line[]
  toBuy: number
  total: number
  coverage: number
}

export type LandingDetail = {
  lines: { n: string; q: string }[]
  steps: string[]
  attribution: string
  // Set when the method uses foods the ingredient list leaves out.
  incomplete: string
}

export type LandingApi = {
  total: number
  stats: { recipes: number; ingredients: number }
  examples: DemoExample[]
  rankDemo(labels: string[], mode: Mode): Promise<DemoItem[]>
  recipes: LandingRecipe[]
  vocab: string[]
  // `count` is every recipe the finder matched; `hits` is the first page of them.
  rank(pantry: string[]): Promise<{ hits: LandingHit[]; unmatched: string[]; count: number }>
  detail(slug: string): Promise<LandingDetail>
}

// Lines the PDF parser merged into one ingredient; split back into the
// card's own two ingredients.
const MERGED: Record<string, string[]> = {
  'Frozen chopped spinach, thawed, drained eggs, beaten': ['Frozen chopped spinach, thawed, drained', 'Eggs, beaten'],
  'Canned low-sodium tomato paste chips Low-sodium tortilla chips': ['Canned low-sodium tomato paste', 'Low-sodium tortilla chips'],
  'Low-sodium soy sauce leaves Fresh romaine lettuce, outer leaves': ['Low-sodium soy sauce', 'Fresh romaine lettuce, outer leaves'],
  'Fresh avocado, peeled, pitted, sliced quarters Fresh limes, quartered': ['Fresh avocado, peeled, pitted, sliced', 'Fresh limes, quartered'],
  'Ground black pepper fennel seed': ['Ground black pepper', 'Fennel seed'],
  'Vegetable oil small pepper Dried New Mexican chili pepper': ['Vegetable oil', 'Dried New Mexican chili pepper'],
  'C anned low-sodium black beans, drained, rinsed': ['Canned low-sodium black beans, drained, rinsed'],
  'chips Low-sodium tortilla chips': ['Low-sodium tortilla chips'],
}

// Names a cook would write on a label, for card names the rules below can't
// shorten well.
const NAMED: Record<string, string> = {
  'Eggs, beaten': 'eggs',
  'Fennel seed': 'fennel seed',
  'Dried New Mexican chili pepper': 'dried chili pepper',
  'Fresh romaine lettuce, outer leaves': 'romaine lettuce',
  'Low-sodium tortilla chips': 'tortilla chips',
  'Fresh limes, quartered': 'limes',
  'Egg, beaten': 'eggs',
  'Enriched all-purpose flour': 'all-purpose flour',
  'Extra virgin olive oil': 'olive oil',
  'Raw ground turkey, lean': 'ground turkey',
  'Tilapia fish filets, raw,': 'tilapia fillets',
  'Cooked diced chicken,': 'chicken',
  'Cooked chicken strips': 'chicken strips',
  'Fresh Lime juice': 'lime juice',
  'Fresh lime juice (optional)': 'lime juice',
  'Fresh lemon, juiced': 'lemon',
  'Lemon zest (make zest from juiced lemon)': 'lemon zest',
  'Mini whole-wheat rolls (small dinner roll size)': 'whole-wheat rolls',
  'Whole-wheat lasagna sheets, no-boil, 3 ½” x 7” sheets': 'whole-wheat lasagna sheets',
  'Low-fat, reduced-sodium cream of chicken soup': 'cream of chicken soup',
  'Pepitas/Pumpkin seeds': 'pumpkin seeds',
  'Low-fat granola, no fruit': 'granola',
  'Brown and wild rice blend, dry': 'brown and wild rice',
  'Brown rice, long-grain, regular, dry': 'brown rice',
  'Lentils, green or brown, dry': 'lentils',
  'Canned low-sodium garbanzo beans (chickpeas), drained, rinsed': 'chickpeas',
  'Canned low-sodium garbanzo beans (chickpeas), with liquid': 'chickpeas',
  'Low-sodium meatless spaghetti sauce': 'spaghetti sauce',
  'Fat-free half and half': 'half and half',
}

const DROP =
  /^(fresh|frozen|canned|cooked|raw|low-sodium|low-fat|reduced-fat|reduced-sodium|fat-free|extra-lean|lean|light)\s+/i
const KEEP_CASE = new Set(['Dijon', 'Swiss', 'Navy', 'Mexican', 'Worcestershire', 'Granny', 'Smith'])

// "Canned low-sodium black beans, drained, rinsed" reads "black beans".
function labelName(name: string) {
  if (NAMED[name]) return NAMED[name]
  let s = name.replace(/\s*\([^)]*\)/g, '').replaceAll('*', '')
  s = s.split(',')[0].trim()
  let prev = ''
  while (prev !== s) {
    prev = s
    s = s.replace(DROP, '')
  }
  return s
    .trim()
    .replace(/,$/, '')
    .split(/\s+/)
    .map((w) => (KEEP_CASE.has(w) ? w : w.toLowerCase()))
    .join(' ')
}

function cardParts(name: string) {
  return MERGED[name] ?? [name]
}

function cleanTitle(name: string) {
  return name.replace(/\s*\([^)]*\)/g, '').trim()
}

function measuredNote(n: Nutrition | null | undefined) {
  if (!n) return ''
  const share = n.lines_total ? `${n.lines_used} of ${n.lines_total} lines measured` : 'from ingredient data'
  return `Worked out from Cooker's ingredient data, ${share}.`
}

function toRecipe(r: RecipeList): LandingRecipe {
  const n = r.nutrition
  return {
    slug: r.slug ?? String(r.id),
    name: cleanTitle(r.name),
    serves: r.servings ?? null,
    size: r.serving_size,
    url: r.source_url,
    license: r.license,
    source: r.source_title,
    kcal: n ? n.kcal : null,
    protein: n ? n.protein_g : null,
    carbs: n ? n.carbs_g : null,
    fat: n ? n.fat_g : null,
    fiber: n ? n.fiber_g : null,
    partial: n ? n.lines_used < n.lines_total : false,
    measured: measuredNote(n),
  }
}

// A starting pool of recipes. Tickets add the recipes the finder ranks, and a
// #r-slug link loads its own recipe, so the page never needs the whole list.
async function someRecipes() {
  return (await getRecipes({ pageSize: 100 })).items
}

// The recipe a #r-slug link names, so the sheet can open on a recipe that is
// not on the rail.
async function linkedRecipe() {
  const m = location.hash.match(/^#r-([a-z0-9-]+)$/)
  if (!m) return null
  try {
    return await getRecipeBySlug(m[1])
  } catch {
    return null
  }
}

// Words the label writer completes to: the app's most used ingredients by
// their label names, commonest words first, then the staples the page suggests.
// How a cook would write a food the vocabulary found: no prep words, so
// "finely chopped fresh cilantro" is "cilantro".
const PREP =
  /^(?:finely|coarsely|freshly|thinly|roughly|minced|chopped|diced|sliced|grated|shredded|crushed|packed|fresh)\s+/i
// Name parts that describe a food rather than name one ("raw", "grated").
const DESCRIPTOR = new Set(
  ('raw dried ground hard grated shredded nonfat fresh frozen cooked boiled plain whole regular ' +
    'canned drained enriched unenriched bleached unbleached sweetened unsweetened salted unsalted ' +
    'reduced low fat free lean prepared commercial ready-to-eat solids leaves mature seeds seed ' +
    'part skim moisture large small medium baked roasted toasted unprepared with without and or')
    .split(' '),
)
const NOT_A_LABEL = new Set(['spices', 'spice', 'seasoning'])

function writerWord(part: string) {
  let w = labelName(part)
  let prev = ''
  while (prev !== w) {
    prev = w
    w = w.replace(PREP, '')
  }
  return w.trim()
}

// USDA names put the food after the comma ("Spices, cumin seed", "Cheese,
// mozzarella, nonfat"), so later parts count too: up to two words, and not
// only descriptors.
function vocabularyWords(name: string) {
  const words: string[] = []
  for (const line of cardParts(name)) {
    const [first, ...rest] = line.split(',')
    words.push(writerWord(first))
    for (const part of rest) {
      const w = writerWord(part)
      const tokens = w.toLowerCase().split(/\s+/).filter(Boolean)
      if (tokens.length && tokens.length <= 2 && tokens.some((t) => !DESCRIPTOR.has(t) && !/\d/.test(t)))
        words.push(w)
    }
  }
  return words.filter((w) => w && !NOT_A_LABEL.has(w.toLowerCase()))
}

function vocabulary(names: string[], extra: string[]) {
  const count = new Map<string, number>()
  for (const name of names)
    for (const w of vocabularyWords(name)) count.set(w, (count.get(w) ?? 0) + 1)
  for (const w of extra) count.set(w, (count.get(w) ?? 0) + 50)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(([w]) => w)
}

// The wanted recipes as the finder ranks them, in one request: the finder
// ranks just these, and they keep the order they hold among all its results.
async function finderFor(ingredients: string, mode: Mode, wanted: Set<string>) {
  return (await getFinder({ ingredients, mode, pageSize: 50, slugs: [...wanted] })).items
}

export async function loadLandingApi(staples: string[]): Promise<LandingApi> {
  // Only what the hero needs is awaited. The full recipe list and the label
  // writer's vocabulary fill in behind it, into the same arrays and map.
  const stats = await getStats()
  const recipes: LandingRecipe[] = []
  const bySlug = new Map<string, LandingRecipe>()
  const vocab: string[] = [...staples]
  someRecipes().then(
    (list) => {
      for (const r of list.map(toRecipe)) if (!bySlug.has(r.slug)) { bySlug.set(r.slug, r); recipes.push(r) }
    },
    () => {},
  )
  getPopularIngredients().then(
    (ingredients) => vocab.splice(0, vocab.length, ...vocabulary(ingredients.map((i) => i.name), staples)),
    () => {},
  )
  const know = (r: LandingRecipe) => {
    if (!bySlug.has(r.slug)) { bySlug.set(r.slug, r); recipes.push(r) }
    return bySlug.get(r.slug) as LandingRecipe
  }
  const details = new Map<string, Promise<LandingDetail>>()
  const demoRanks = new Map<string, Promise<DemoItem[]>>()
  // The example recipes' card lengths, for an example the finder leaves out.
  // An example that fails to load is left off the mini rail; it never takes
  // the rest of the page down with it.
  const settled = await Promise.allSettled(
    DEMO.slugs.map(async (slug) => {
      const d = await getRecipeBySlug(slug)
      const total = d.ingredients.flatMap((line) => cardParts(line.display_name)).length
      return { slug, name: cleanTitle(d.name), total }
    }),
  )
  const examples: DemoExample[] = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  const linked = await linkedRecipe()
  if (linked) know(toRecipe(linked))

  return {
    total: stats.recipes,
    stats: { recipes: stats.recipes, ingredients: stats.ingredients_total },
    examples,
    rankDemo(labels, mode) {
      const key = mode + '|' + [...labels].sort().join(',')
      let p = demoRanks.get(key)
      if (!p) {
        p = finderFor(labels.join(', '), mode, new Set(examples.map((e) => e.slug))).then((items) =>
          pickDemo(
            items.map((item) => {
              const need = item.missing.flatMap((name) => cardParts(name).map(labelName))
              const toBuy = need.length
              return {
                have: item.matched,
                need,
                slug: item.recipe.slug ?? String(item.recipe.id),
                name: cleanTitle(item.recipe.name),
                toBuy,
                used: item.matched.length,
                total: Math.max(item.total_ingredients, toBuy),
                coverage: item.pantry_coverage,
              }
            }),
            examples,
          ),
        )
        p.catch(() => demoRanks.delete(key))
        demoRanks.set(key, p)
      }
      return p
    },
    recipes,
    vocab,
    async rank(pantry) {
      if (!pantry.length) return { hits: [], unmatched: [], count: 0 }
      const res = await getFinder({ ingredients: pantry.join(', '), mode: 'any', pageSize: 50 })
      const hits = res.items.map((item): LandingHit => {
        const slug = item.recipe.slug ?? String(item.recipe.id)
        const need = item.missing.flatMap((name) => cardParts(name).map((part) => ({ n: labelName(part) })))
        return {
          r: know(bySlug.get(slug) ?? toRecipe(item.recipe)),
          have: item.matched.map((n) => ({ n })),
          need,
          toBuy: need.length,
          total: Math.max(item.total_ingredients, need.length),
          coverage: item.pantry_coverage,
        }
      })
      return { hits: byFewestToBuy(hits), unmatched: res.unmatched, count: res.count }
    },
    detail(slug) {
      let p = details.get(slug)
      if (!p) {
        p = getRecipeBySlug(slug).then((d) => ({
          lines: [...d.ingredients]
            .sort((a, b) => a.position - b.position)
            .flatMap((line) =>
              cardParts(line.display_name).map((part, j) => ({ n: labelName(part), q: j === 0 ? line.quantity_text.trim() : '' })),
            ),
          steps: d.directions
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          attribution: d.attribution,
          incomplete: d.ingredients_incomplete ? incompleteNote(d.missing_ingredients) : '',
        }))
        p.catch(() => details.delete(slug))
        details.set(slug, p)
      }
      return p
    },
  }
}
