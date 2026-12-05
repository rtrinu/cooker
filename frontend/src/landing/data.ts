// What the homepage's kitchen pass needs from the API, in the shapes its
// script draws from. Ranking is the app's own finder (the same endpoint the
// Finder page uses); recipe cards and steps come from the recipe endpoints.
import {
  getAllIngredients,
  getFinder,
  getRecipeBySlug,
  getRecipes,
  getStats,
  type Nutrition,
  type RecipeList,
} from '../api/client'
import { landingFigures, landingKcalText, type RangeFacts } from '../lib/nutritionRanges'
import { DEMO, pickDemo, type DemoExample, type DemoItem, type Mode } from './rules'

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
  // How the figures were reached, in words, or '' when there are none.
  measured: string
  // The ticket's calorie line once nutrition ranges are live, else null.
  kcalText: string | null
  // Per-serving ranges as text once live and usable, else null.
  rangeFacts: RangeFacts | null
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
  const figures = landingFigures(n, r.nutrition_ranges)
  return {
    slug: r.slug ?? String(r.id),
    name: cleanTitle(r.name),
    serves: r.servings ?? null,
    size: r.serving_size,
    url: r.source_url,
    license: r.license,
    source: r.source_title,
    kcal: figures.kcal,
    protein: figures.protein,
    carbs: figures.carbs,
    fat: figures.fat,
    fiber: figures.fiber,
    measured: figures.rangeFacts
      ? `Worked out from Cooker's ingredient data: ${figures.rangeFacts.label}, per serving.`
      : landingKcalText(r.nutrition_ranges) ? '' : measuredNote(n),
    kcalText: landingKcalText(r.nutrition_ranges),
    rangeFacts: figures.rangeFacts,
  }
}

async function allRecipes() {
  const first = await getRecipes({ pageSize: 100 })
  const pages = Math.ceil(first.count / 100)
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => getRecipes({ page: i + 2, pageSize: 100 })),
  )
  return [first, ...rest].flatMap((page) => page.items)
}

// Words the label writer completes to: every ingredient the app knows by its
// label name, most used first, then the staples the page suggests.
function vocabulary(names: string[], extra: string[]) {
  const count = new Map<string, number>()
  for (const name of names)
    for (const part of cardParts(name)) {
      const w = labelName(part)
      if (w) count.set(w, (count.get(w) ?? 0) + 1)
    }
  for (const w of extra) count.set(w, (count.get(w) ?? 0) + 50)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(([w]) => w)
}

// Every page of a finder query, until the wanted recipes have all turned up
// (the finder answers at most 50 a page).
async function finderAll(ingredients: string, mode: Mode, wanted: Set<string>) {
  const first = await getFinder({ ingredients, mode, pageSize: 50 })
  const items = [...first.items]
  const missing = () => [...wanted].some((slug) => !items.some((i) => (i.recipe.slug ?? String(i.recipe.id)) === slug))
  const pages = Math.ceil(first.count / 50)
  for (let page = 2; page <= pages && missing(); page++) items.push(...(await getFinder({ ingredients, mode, pageSize: 50, page })).items)
  return items
}

export async function loadLandingApi(staples: string[]): Promise<LandingApi> {
  // Only what the hero needs is awaited. The full recipe list and the label
  // writer's vocabulary fill in behind it, into the same arrays and map.
  const stats = await getStats()
  const recipes: LandingRecipe[] = []
  const bySlug = new Map<string, LandingRecipe>()
  const vocab: string[] = [...staples]
  allRecipes().then(
    (list) => {
      for (const r of list.map(toRecipe)) if (!bySlug.has(r.slug)) { bySlug.set(r.slug, r); recipes.push(r) }
    },
    () => {},
  )
  getAllIngredients().then(
    (ingredients) => vocab.splice(0, vocab.length, ...vocabulary(ingredients.items.map((i) => i.name), staples)),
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
      const total = d.ingredients.flatMap((line) => cardParts(line.ingredient.name)).length
      return { slug, name: cleanTitle(d.name), total }
    }),
  )
  const examples: DemoExample[] = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))

  return {
    total: stats.recipes,
    stats: { recipes: stats.recipes, ingredients: stats.ingredients_total },
    examples,
    rankDemo(labels, mode) {
      const key = mode + '|' + [...labels].sort().join(',')
      let p = demoRanks.get(key)
      if (!p) {
        p = finderAll(labels.join(', '), mode, new Set(examples.map((e) => e.slug))).then((items) =>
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
      return { hits, unmatched: res.unmatched, count: res.count }
    },
    detail(slug) {
      let p = details.get(slug)
      if (!p) {
        p = getRecipeBySlug(slug).then((d) => ({
          lines: [...d.ingredients]
            .sort((a, b) => a.position - b.position)
            .flatMap((line) =>
              cardParts(line.ingredient.name).map((part, j) => ({ n: labelName(part), q: j === 0 ? line.quantity_text.trim() : '' })),
            ),
          steps: d.directions
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          attribution: d.attribution,
        }))
        p.catch(() => details.delete(slug))
        details.set(slug, p)
      }
      return p
    },
  }
}
