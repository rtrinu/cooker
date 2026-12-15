"""Turn the landing page's script (app.js + wall.js) into a module that
mounts into one root element and tears down cleanly, with data from the API."""
import re, sys
from pathlib import Path

site = Path(sys.argv[1])
out = Path(sys.argv[2])
app = (site / 'app.js').read_text()
wall = (site / 'wall.js').read_text()
app = app.replace('<!--WALL-->', wall)
app = app.replace('// ---------- boot ----------', (site / 'minirail.js').read_text() + '\n// ---------- boot ----------', 1)

def sub(old, new, count=1):
    global app
    if old not in app:
        raise SystemExit('missing: ' + old[:90])
    app = app.replace(old, new, count)

# ---- data from the API ----
sub("const RECIPES = DATA.recipes\nconst BY_SLUG = Object.fromEntries(RECIPES.map((r) => [r.slug, r]))",
    "const RECIPES = api.recipes\nconst TOTAL = api.total\n// the recipe list fills in after the hero; look recipes up as they arrive\nconst BY_SLUG = new Proxy({}, { get: (_, slug) => RECIPES.find((r) => r.slug === slug) })")
a = app.index('const VOCAB = (() => {'); b = app.index('})()', a) + 4
app = app[:a] + 'const VOCAB = api.vocab' + app[b:]
sub("let tweaks = { ...TWEAK_DEFAULTS }", "const tweaks = { ...TWEAK_DEFAULTS }")
sub("  store.set('cooker-tweaks', tweaks)\n", "")

# the engine's count comes from the finder's total, not the page it shows
app = app.replace('  unmatched = res.unmatched\n  onRail = hits.length\n', '  unmatched = res.unmatched\n', 1)

# ranking is a request now: labels answer at once, the rail when the finder does
sub("""function update(first) {
  const res = findRecipes(RECIPES, pantry)
  hits = res.hits
  unmatched = res.unmatched
""", """let rankSeq = 0
let ranked = false
function update(first) {
  const my = ++rankSeq
  store.set('cooker-kitchen', isExample ? null : pantry)
  renderLabels()
  return api.rank([...pantry]).then((res) => {
    if (dead || my !== rankSeq) return
    hits = res.hits
    onRail = res.count
    unmatched = res.unmatched
    ranked = true
    paint(first)
  }, () => { if (!dead && my === rankSeq) $('#hint').textContent = "The rail can't reach the kitchen right now. Try again in a moment." })
}
function paint(first) {
""")
sub("""  if (!first) announce()
  store.set('cooker-kitchen', isExample ? null : pantry)
}""", """  if (!first) announce()
}""")
app = app.replace('RECIPES.length', 'TOTAL')

# ties: the finder breaks them by the share of the recipe you already have

# meters: the finder's own count of the card's ingredients
sub("const pct = Math.round((h.have.length / h.r.lines.length) * 100)", "const got = Math.max(0, h.total - h.toBuy)\n  const pct = Math.round((got / Math.max(1, h.total)) * 100)")
sub('aria-label="${h.have.length} of ${h.r.lines.length} ingredients in your kitchen"', 'aria-label="${got} of ${h.total} ingredients in your kitchen"')

# nutrition may not be measured yet
sub("${Math.round(r.kcal)} kcal a serving", "${r.kcal != null ? (r.partial ? '≥ ' : '') + Math.round(r.kcal) + (r.serves ? ' kcal a serving' : ' kcal, whole recipe') : 'kcal not measured'}")
app = app.replace('No recipe in this preview uses', 'No recipe in Cooker uses').replace('no recipe in this preview matches yet', 'no recipe in Cooker matches yet')
sub("<span>Serves ${r.serves}</span>", "<span>${r.serves ? 'Serves ' + r.serves : ''}</span>")

# the sheet loads the card's lines and steps when it opens
a = app.index('function openSheet(slug) {'); b = app.index('function closeSheet()')
app = app[:a] + r'''// A partial panel is a lower bound, so its figures read "at least".
const num = (v, unit = '', atLeast = false) => (v == null ? '<b>–</b>' : `<b>${atLeast ? '≥ ' : ''}${unit ? Math.round(v * 10) / 10 : Math.round(v)}${unit ? `<small>${unit}</small>` : ''}</b>`)
const factsHTML = (r) => `<div>${num(r.kcal, '', r.partial)}<span>kcal</span></div><div>${num(r.protein, 'g', r.partial)}<span>protein</span></div><div>${num(r.carbs, 'g', r.partial)}<span>carbs</span></div><div>${num(r.fat, 'g', r.partial)}<span>fat</span></div><div>${num(r.fiber, 'g', r.partial)}<span>fiber</span></div>`
let sheetSeq = 0
function openSheet(slug) {
  const r = BY_SLUG[slug]
  if (!r) return
  const my = ++sheetSeq
  const hit = hits.find((h) => h.r.slug === slug)
  const head = `<div class="sh-meta"><span>${hit ? `No ${no2(hits.indexOf(hit))} · off the rail` : 'Not on your rail yet'}</span><span class="sv">${r.serves ? 'Serves ' + r.serves : ''}</span></div>
<h2 id="sh-title">${esc(title(r.name))}</h2>`
  $('#sh-body').innerHTML = head + '<p class="sh-wait">Fetching the card…</p>'
  lastFocus = document.activeElement
  $('#sheet').inert = false
  $('#sheet').classList.add('on')
  $('#scrim').classList.add('on')
  $('#sheet').scrollTop = 0
  setTimeout(() => $('#sheet').focus({ preventScroll: true }), 30)
  try { history.replaceState(history.state, '', '#r-' + slug) } catch {}
  api.detail(slug).then((d) => {
    if (dead || my !== sheetSeq) return
    const needSet = new Set(hit ? hit.need.map((l) => l.n) : d.lines.map((l) => l.n))
    const need = hit ? hit.need : d.lines
    const buyText = need.map((l) => l.n).join('\n')
    let lost = false
    const lines = d.lines.map((l) => {
      const has = !needSet.has(l.n)
      GLYPH.lastIndex = 0
      if (l.q && unclear(l.q)) lost = true
      GLYPH.lastIndex = 0
      return `<li class="${has ? 'have' : 'need'}"><i>${has ? '✓' : '□'}</i><span class="q">${l.q ? mendAmount(l.q) : ''}</span><span>${has ? esc(l.n) : `<mark>${esc(l.n)}</mark>`}</span></li>`
    }).join('')
    const steps = d.steps.map((st) => { GLYPH.lastIndex = 0; if (unclear(st)) lost = true; GLYPH.lastIndex = 0; return `<li>${mendAmount(st)}</li>` }).join('')
    $('#sh-body').innerHTML = `${head}
<div class="sh-buy">${need.length ? `<b>${need.length}</b> <span>To buy: ${esc(need.map((l) => l.n).join(', '))}</span>` : '<b>0</b> <span>To buy. You have everything on the card.</span>'}</div>
${need.length ? '<button type="button" class="copy link" id="copy">Copy the shopping list</button>' : ''}
<div class="facts top">${factsHTML(r)}</div>
<h3>Ingredients</h3><ul class="ing">${lines}</ul>
<h3>Method</h3><ol class="steps">${steps}</ol>
<h3>${r.serves ? `Nutrition per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}` : 'Nutrition for the whole recipe'}</h3>
<div class="facts">${factsHTML(r)}</div>
<p class="src">${lost ? '“?” marks an amount the source PDF lost; check it on the original card. ' : ''}${r.measured ? esc(r.measured) + ' ' : 'No nutrition figures yet: Cooker has not measured this card. '}${d.attribution ? esc(d.attribution) + ' ' : ''}<a href="/recipes/${esc(slug)}">The full recipe page →</a>${r.url ? ` · <a href="${esc(r.url)}" rel="noopener">The original card ↗</a>` : ''}</p>`
    const copy = $('#copy')
    if (copy) copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(buyText); copy.textContent = 'Copied' } catch { copy.textContent = 'Copying is blocked here' }
    })
  }, () => { if (!dead && my === sheetSeq) $('#sh-body').innerHTML = head + `<p class="sh-wait">This card didn't load. <a href="/recipes/${esc(slug)}">Open the recipe page →</a></p>` })
}
''' + app[b:]
sub("try { history.replaceState(null, '', location.pathname + location.search) } catch {}",
    "try { history.replaceState(history.state, '', location.pathname + location.search) } catch {}")

# the back of ticket No 01: measured figures or an honest gap
a = app.index('function renderPanel() {'); b = app.index('// On wide screens the notes sit beside the label')
app = app[:a] + r"""function renderPanel() {
  const r = hits[0] ? hits[0].r : RECIPES[0]
  if (!r) return
  if (hits[0]) $('#panel-front').innerHTML = ticketHTML(hits[0], 0, 0)
  const g = (v) => (v == null ? '<span class="nm">not measured</span>' : `<b>${r.partial ? '≥ ' : ''}${Math.round(v * 10) / 10} g</b>`)
  $('#panel').innerHTML = `<div class="back">Back of ticket No 01</div><h3>${esc(title(r.name))}</h3><div class="fact" style="border:0;padding-top:0">${r.serves || r.kcal == null ? `Per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}` : 'Whole recipe, serving count not given'}</div>
<div class="fact big"><span>Calories</span><span>${r.kcal != null ? (r.partial ? '≥ ' : '') + Math.round(r.kcal) : '–'}</span><div class="note-row n1" aria-hidden="true">${r.kcal == null ? 'no number until someone measures it' : 'added up from its ingredients'}</div></div>
<div class="fact"><span>Protein</span>${g(r.protein)}</div><div class="fact"><span>Carbohydrate</span>${g(r.carbs)}</div>
<div class="fact"><span>Fat</span>${g(r.fat)}</div><div class="fact"><span>Fiber</span>${g(r.fiber)}</div>
<div class="gaps"><div class="fact gap"><span>Sodium</span><span>not measured</span></div><div class="fact gap"><span>Sugars</span><span>not measured</span></div><div class="note-row n2" aria-hidden="true">nobody measured these, so no number</div></div>
<p class="src">${r.measured ? esc(r.measured) : 'No figures yet: Cooker has not measured this recipe.'} ${esc(r.license || '')}</p>`
}

""" + app[b:]
# the app's homepage has no sources section and no note about sources
sub(", ['.src', 'every figure keeps its source and licence']", "")
sub("src = $('#sources').getBoundingClientRect()", "src = $('#ranking').getBoundingClientRect()")
sub("if (STATS) new IntersectionObserver(", "if (STATS && $('.figs')) new IntersectionObserver(")
sub("['.fact.big', 'straight off the card']", "['.fact.big', hits[0] && hits[0].r.kcal == null ? 'no number until someone measures it' : 'added up from its ingredients']")

# boot: after the first rank, then the lamp
a = app.index('function start(saved) {');
app = app[:a] + r'''function start() {
  applyTweaks()
  $('#r-count').textContent = 'ranking…'
  for (const id of ['#n-recipes', '#n-recipes-2', '#n-recipes-3']) { const el = $(id); if (el) el.textContent = TOTAL }
  hangSetLamps()
  // the hero's ranking goes first; the example rail waits its turn
  const first = update(true)
  const afterHero = first.catch(() => {})
  MiniRail($('#ranking'), (l, m) => afterHero.then(() => api.rankDemo(l, m)), api.examples)
  Wall.draw()
  setTimeout(Wall.draw, 400)
  const lightUp = () => $('#top').classList.add('lit')
  first.then(() => {
    if (dead) return
    if (reduced()) lightUp(); else setTimeout(lightUp, 380 + Math.min(hits.length, 7) * 110)
    routeHash()
  })
  let rw = window.innerWidth
  window.addEventListener('resize', () => { if (!ranked) return; if (Math.abs(window.innerWidth - rw) > 2) { rw = window.innerWidth; renderRail(false); renderTallyReceipt() } placeLamps(); placeSideNotes() })
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (dead || !ranked) return; renderRail(false); placeLamps(); placeSideNotes() })
}
start()
'''

# ---- sheet: say when the ingredient list looks incomplete ----
sub("<h3>Ingredients</h3><ul class=\"ing\">${lines}</ul>",
    "<h3>Ingredients</h3><ul class=\"ing\">${lines}</ul>${d.incomplete ? `<p class=\"sh-warn\">${esc(d.incomplete)}</p>` : ''}")

# ---- rail drag: throw speed from recent movement, not one event ----
# The prototype took the throw speed from the gap between two pointer events,
# which can be 1 ms, so a burst of events flung the rail thousands of pixels,
# and a drag held still before release still threw. A new grab also fought a
# coast still running.
a = app.index("let drag = null, dragged = false, coastV = 0")
b = app.index("  requestAnimationFrame(coast)\n})\n", a) + len("  requestAnimationFrame(coast)\n})\n")
app = app[:a] + """let drag = null, dragged = false, coasting = 0
const THROW_WINDOW = 100, THROW_MAX = 3000
wrap.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  cancelAnimationFrame(coasting)
  drag = { x: e.clientX, sl: wrap.scrollLeft, trail: [[performance.now(), e.clientX]] }
  dragged = false
})
// a drag is not a text selection, nor a link being dragged off the page
wrap.addEventListener('selectstart', (e) => { if (drag) e.preventDefault() })
wrap.addEventListener('dragstart', (e) => e.preventDefault())
window.addEventListener('pointermove', (e) => {
  if (!drag) return
  const dx = e.clientX - drag.x
  if (!dragged && Math.abs(dx) > 6) { dragged = true; wrap.style.scrollSnapType = 'none'; wrap.style.cursor = 'grabbing'; try { wrap.setPointerCapture(e.pointerId) } catch {} }
  if (dragged) {
    const now = performance.now()
    drag.trail.push([now, e.clientX])
    while (drag.trail.length > 2 && now - drag.trail[0][0] > THROW_WINDOW) drag.trail.shift()
    wrap.scrollLeft = drag.sl - dx
  }
})
window.addEventListener('pointerup', () => {
  if (!drag) return
  const trail = drag.trail
  drag = null
  wrap.style.cursor = ''
  if (!dragged) return
  // speed over the last ~100 ms; none if the pointer had stopped
  const now = performance.now()
  const [t0, x0] = trail[0], [t1, x1] = trail[trail.length - 1]
  let v = 0
  if (!reduced() && now - t1 < 60 && t1 - t0 >= 16) v = Math.max(-THROW_MAX, Math.min(THROW_MAX, -(x1 - x0) / (t1 - t0) * 1000))
  let last = now
  const coast = (time) => {
    const dt = Math.min(0.05, (time - last) / 1000); last = time
    v *= Math.pow(0.04, dt)
    wrap.scrollLeft += v * dt
    if (Math.abs(v) > 20) coasting = requestAnimationFrame(coast)
    else wrap.style.scrollSnapType = ''
  }
  coasting = requestAnimationFrame(coast)
})
""" + app[b:]

# ---- scope to the root element ----
app = app.replace("const $ = (s, el = document) => el.querySelector(s)", "const $ = (s, el = ROOT) => el.querySelector(s)")
app = app.replace('document.documentElement', 'ROOT')
app = app.replace('document.querySelectorAll(', 'ROOT.querySelectorAll(')
app = app.replace('document.querySelector(', 'ROOT.querySelector(')
app = app.replace("document.getElementById('flip')", "ROOT.querySelector('#flip')")
app = app.replace('document.body.prepend(cv)', 'ROOT.prepend(cv)')
app = app.replace('document.body.appendChild(probe)', 'ROOT.appendChild(probe)')
# global listeners end with the page
app = re.sub(r'(?<![.\w])addEventListener\(', 'window.addEventListener(', app)
app = app.replace('window.addEventListener(', 'onWin(').replace('document.addEventListener(', 'onDoc(')

header = r'''import { DEMO, ctaText, decidingRule, finderHref, pickDemo, tieRules } from './rules.ts'
// The homepage's kitchen pass: tickets on a rail ranked by the app's finder,
// a WebGL tile wall lit by heat lamps, and one evening's service as you
// scroll. Ported from the landing-page design (docs/design/landing-2026-11-30).
// It owns everything inside `ROOT` and draws from `api`; the returned
// function stops every listener, observer, timer and frame it started.
/* eslint-disable */
export function mountLanding(ROOT, api) {
  let dead = false
  const ac = new AbortController()
  const onWin = (t, f, o) => window.addEventListener(t, f, { ...(typeof o === 'object' ? o : {}), signal: ac.signal })
  const onDoc = (t, f, o) => document.addEventListener(t, f, { ...(typeof o === 'object' ? o : {}), signal: ac.signal })
  const watchers = []
  const IntersectionObserver = class extends window.IntersectionObserver { constructor(...a) { super(...a); watchers.push(this) } }
  const MutationObserver = class extends window.MutationObserver { constructor(...a) { super(...a); watchers.push(this) } }
  const requestAnimationFrame = (f) => (dead ? 0 : window.requestAnimationFrame((t) => { if (!dead) f(t) }))
  const setTimeout = (f, ms) => window.setTimeout(() => { if (!dead) f() }, ms)
  const clearTimeout = (id) => window.clearTimeout(id)

'''
footer = r'''
  return () => {
    dead = true
    ac.abort()
    for (const w of watchers) w.disconnect()
  }
}
'''
body = '\n'.join(('  ' + l) if l.strip() else l for l in app.split('\n'))
out.write_text(header + body + footer)
print('ok', len(header + body + footer))
