// node check-home-edges.cjs <baseUrl>
// Edge cases for the homepage's mini rail and calls to action, from the
// branch review: one example failing to load, autoplay never choosing the
// Finder's mode, stale rankings, the not-yet-ranked slip, quiet autoplay
// for screen readers, resizing, and tape size. Exits 0 when all pass.
// Playwright is a frontend dev dependency; find it there.
const { chromium } = require(require.resolve('playwright', { paths: [__dirname, require('path').join(__dirname, '../../../../frontend')] }))
const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '')
const fails = []
const fail = (m) => fails.push(m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function open(b, w = 1440, before) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  if (before) await before(p)
  await p.goto(BASE + '/'); await p.waitForTimeout(4000)
  return { ctx, p, errs }
}
const toSection = (p) => p.evaluate(() => document.querySelector('#ranking').scrollIntoView())
;(async () => {
  const b = await chromium.launch()
  // I1: one example recipe failing to load leaves the hero working
  {
    const { ctx, p, errs } = await open(b, 1440, (p) => p.route('**/api/recipes/slug/rainbow-rice', (r) => r.abort()))
    const s = await p.evaluate(() => ({ off: document.querySelector('.landing').classList.contains('offline'), n: document.querySelectorAll('#track .ticket').length }))
    if (s.off || !s.n) fail(`I1: one example failing took the page offline (offline=${s.off}, tickets=${s.n})`)
    if (errs.length) fail('I1: ' + errs.join(' | '))
    await ctx.close()
  }
  // I5a: autoplay waits until the section is on screen
  // I2: autoplay never changes the mode the calls to action send
  // I5b: autoplay is silent for screen readers
  {
    const { ctx, p } = await open(b)
    const tapes0 = await p.evaluate(() => [...document.querySelectorAll('#ranking .dtapes .tape')].length)
    await wait(9000)
    const tapes1 = await p.evaluate(() => [...document.querySelectorAll('#ranking .dtapes .tape')].length)
    const most1 = await p.evaluate(() => document.querySelector('#ranking .ptab[data-mode=most]').getAttribute('aria-pressed'))
    if (tapes1 !== tapes0 || most1 === 'true') fail('I5: autoplay ran while the section was off screen')
    await toSection(p)
    const live0 = await p.evaluate(() => document.querySelector('#live').textContent)
    let sawMost = false, leaked = false
    for (let i = 0; i < 40; i++) {
      await wait(500)
      const s = await p.evaluate(() => ({ most: document.querySelector('#ranking .ptab[data-mode=most]').getAttribute('aria-pressed') === 'true', href: [...document.querySelectorAll('#cta-hero, #cta-close, #nav-cta')].map((a) => a.getAttribute('href')).join(' ') }))
      if (s.most) sawMost = true
      if (/mode=most/.test(s.href)) leaked = true
    }
    if (!sawMost) fail('I2: autoplay never showed Most (test could not observe the leak)')
    if (leaked) fail('I2: autoplay put mode=most on a call to action')
    const live1 = await p.evaluate(() => document.querySelector('#live').textContent)
    if (live1 !== live0) fail('I5: autoplay wrote to the live region: ' + live1)
    if (await p.evaluate(() => document.querySelector('#ranking .means').hasAttribute('aria-live'))) fail('I5: the tab line is a live region')
    // promoted minor: tapes are at least 44px tall
    const h = await p.evaluate(() => Math.min(...[...document.querySelectorAll('#ranking .dtapes .tape')].map((t) => t.getBoundingClientRect().height)))
    if (h < 44) fail('tape height ' + h)
    // I6: resizing keeps the stubs in their own slots
    await p.setViewportSize({ width: 1024, height: 900 }); await wait(1500)
    const boxes = await p.evaluate(() => [...document.querySelectorAll('#ranking .st')].map((s) => { const r = s.getBoundingClientRect(); return [r.left, r.right] }).sort((a, b) => a[0] - b[0]))
    const rail = await p.evaluate(() => { const r = document.querySelector('#ranking .mrail').getBoundingClientRect(); return [r.left, r.right] })
    for (let i = 1; i < boxes.length; i++) if (boxes[i][0] < boxes[i - 1][1] - 30) fail(`I6: stubs overlap after resize (${boxes.map((x) => x.map(Math.round).join('-')).join(' ')})`)
    if (boxes[boxes.length - 1][1] > rail[1] + 40) fail('I6: last stub past the rail after resize')
    await ctx.close()
  }
  // I3: a slow ranking that arrives late does not overwrite a newer one
  {
    const { ctx, p, errs } = await open(b)
    await toSection(p); await wait(1200)
    await p.dispatchEvent('#ranking .mini', 'pointerdown'); await wait(600)
    await p.route('**/api/recipes/finder**', async (r) => { if (/lentils/.test(decodeURIComponent(r.request().url())) && !/brown%20rice|brown rice/.test(decodeURIComponent(r.request().url()))) await wait(2500); r.continue() })
    await p.fill('#mini-add', 'lentils'); await p.press('#mini-add', 'Enter'); await wait(150)
    await p.fill('#mini-add', 'brown rice'); await p.press('#mini-add', 'Enter'); await wait(4000)
    const s = await p.evaluate(async () => {
      const tapes = [...document.querySelectorAll('#ranking .dtapes .tape')].map((t) => t.dataset.t)
      const shown = [...document.querySelectorAll('#ranking .st')].sort((a, b) => a.querySelector('.no').textContent.localeCompare(b.querySelector('.no').textContent)).map((s) => s.dataset.slug)
      // the finder ranks just these, in the order they hold among all results
      // (paging through everything takes minutes on the full archive)
      const res = await (await fetch('/api/recipes/finder?' + new URLSearchParams({ ingredients: tapes.join(', '), mode: 'any', page_size: '50', slugs: shown.join(',') }))).json()
      const order = res.items.map((i) => i.recipe.slug)
      return { shown, order }
    })
    if (s.shown.join() !== s.order.join()) fail(`I3: rail ${s.shown.join()} but the finder says ${s.order.join()}`)
    if (errs.length) fail('I3: ' + errs.join(' | '))
    await ctx.close()
  }
  // I4: before any ranking (finder down), the slip and stubs don't claim numbers
  {
    const { ctx, p } = await open(b, 1440, (p) => p.route('**/api/recipes/finder**', (r) => (/olive/.test(r.request().url()) && /butternut/.test(r.request().url()) ? r.abort() : r.continue())))
    await toSection(p); await wait(1500)
    const s = await p.evaluate(() => ({ slip: document.querySelector('#ranking .slip .items').textContent, tb: [...document.querySelectorAll('#ranking .st .tb')].map((t) => t.textContent) }))
    if (/ready/i.test(s.slip)) fail('I4: slip says ready before any ranking: ' + s.slip)
    if (s.tb.some((t) => /\d+ to buy/.test(t))) fail('I4: stubs show counts before any ranking: ' + s.tb.join(', '))
    await ctx.close()
  }
  await b.close()
  console.log(fails.length ? fails.join('\n') : 'PASS')
  process.exit(fails.length ? 1 : 0)
})()
