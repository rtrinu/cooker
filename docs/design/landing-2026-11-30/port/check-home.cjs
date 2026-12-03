// node check-home.cjs <baseUrl>
// Desktop checks for the homepage (the kitchen pass) against a running app
// with its API: widths, the call to action, the mini rail, the docket, the
// recipe count it prints, and that it unmounts cleanly. Exits 0 when all pass.
const { chromium } = require('playwright')
const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '')
const fails = []
const fail = (m) => fails.push(m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const rail = () => ({
  st: [...document.querySelectorAll('#ranking .st')].sort((a, b) => a.querySelector('.no').textContent.localeCompare(b.querySelector('.no').textContent)).map((s) => s.querySelector('h4').textContent.trim()),
  ft: [...document.querySelectorAll('#ranking .fticket li b')].map((b) => b.textContent.trim()),
  ready: !!document.querySelector('#ranking .st.ready'),
  tapes: [...document.querySelectorAll('#ranking .dtapes .tape')].map((t) => t.textContent.trim()).join('|'),
  most: document.querySelector('#ranking .ptab[data-mode=most]').getAttribute('aria-pressed') === 'true',
})
async function page(b, w) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  await p.goto(BASE + '/'); await p.waitForTimeout(4000)
  return { ctx, p, errs }
}
;(async () => {
  const b = await chromium.launch()
  const stats = await (await fetch(BASE + '/api/stats')).json()
  // the counts match the finder at any database size; the hero is quick
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage()
    const t0 = Date.now(); await p.goto(BASE + '/')
    await p.waitForFunction(() => document.querySelectorAll('#track .ticket h3').length > 0, null, { timeout: 30000 }).catch(() => {})
    const secs = (Date.now() - t0) / 1000
    if (secs > 5) fail(`hero took ${secs.toFixed(1)}s to show tickets`)
    await p.waitForTimeout(1500)
    const c = await p.evaluate(async () => {
      const labels = [...document.querySelectorAll('#labels .tape[data-item]')].map((t) => t.dataset.item)
      const all = JSON.parse(localStorage.getItem('cooker-kitchen') || 'null') || labels
      const res = await (await fetch('/api/recipes/finder?' + new URLSearchParams({ ingredients: all.join(', '), page_size: '1' }))).json()
      return { cta: document.querySelector('#cta-hero').textContent, count: res.count }
    })
    if (c.cta !== `See all ${c.count}, ranked for my kitchen →`) fail(`cta "${c.cta}" but the finder matches ${c.count}`)
    await p.evaluate(() => document.querySelector('#ranking').scrollIntoView()); await p.waitForTimeout(1200)
    await p.dispatchEvent('#ranking .mini', 'pointerdown'); await p.waitForTimeout(800)
    const d = await p.evaluate(async () => {
      const tapes = [...document.querySelectorAll('#ranking .dtapes .tape')].map((t) => t.dataset.t)
      const want = {}
      for (let page = 1; ; page++) {
        const r = await (await fetch('/api/recipes/finder?' + new URLSearchParams({ ingredients: tapes.join(', '), page_size: '50', page: String(page) }))).json()
        for (const it of r.items) want[it.recipe.slug] = it.missing.length
        if (page * 50 >= r.count) break
      }
      return [...document.querySelectorAll('#ranking .st')].map((s) => ({ slug: s.dataset.slug, shown: s.querySelector('.tb').textContent, want: want[s.dataset.slug] }))
    })
    for (const x of d) if (x.want != null && x.shown !== (x.want === 0 ? 'nothing to buy' : `${x.want} to buy`)) fail(`demo ${x.slug}: shows "${x.shown}", finder says ${x.want}`)
    await ctx.close()
  }
  // 1, 2, 8: every desktop width
  for (const w of [1024, 1280, 1440, 1920]) {
    const { ctx, p, errs } = await page(b, w)
    const s = await p.evaluate(() => {
      const h = document.querySelector('h1.poster'), lh = parseFloat(getComputedStyle(h).lineHeight)
      const low = Math.max(...[...document.querySelectorAll('#track .ticket')].map((t) => t.getBoundingClientRect().bottom))
      return { sw: document.documentElement.scrollWidth, iw: innerWidth, n: document.querySelectorAll('#track .ticket').length, cta: document.querySelector('#cta-hero').textContent, lines: h.getBoundingClientRect().height / lh, low, next: document.querySelector('#rk-h').getBoundingClientRect().top }
    })
    if (s.sw > s.iw) fail(`${w}: sideways scroll ${s.sw}`)
    if (!/^See all \d+, ranked for my kitchen →$/.test(s.cta)) fail(`${w}: cta "${s.cta}"`)
    if (w === 1440 && s.lines > 2.2) fail(`1440: headline ${s.lines.toFixed(1)} lines`)
    if (s.low >= s.next) fail(`${w}: hero ticket reaches the next heading`)
    if (errs.length) fail(`${w}: ${errs.join(' | ')}`)
    await ctx.close()
  }
  // 3, 4, 9: the mini rail at 1440
  {
    const { ctx, p, errs } = await page(b, 1440)
    await p.evaluate(() => document.querySelector('#ranking').scrollIntoView())
    let ready = false, firstAny = null, mostDiff = false, sync = 0
    for (let i = 0; i < 70; i++) {
      await wait(500); const s = await p.evaluate(rail)
      if (s.st.length !== 4) { fail('mini rail stubs ' + s.st.length); break }
      if (s.ready) ready = true
      if (!s.most && firstAny === null) firstAny = s.st[0]
      if (s.most && firstAny && s.st[0] !== firstAny) mostDiff = true
      if (s.ft.length && s.ft.join() !== s.st.join()) sync++
    }
    if (!ready) fail('mini rail: READY never shown')
    if (!mostDiff) fail('mini rail: Most never changed No 01')
    if (sync) fail(`mini rail: Finder ticket out of step ${sync} times`)
    await p.dispatchEvent('#ranking .mini', 'pointerdown')
    const a = await p.evaluate(rail); await wait(5000); const z = await p.evaluate(rail)
    if (a.tapes !== z.tapes || a.st.join() !== z.st.join()) fail('mini rail: autoplay continued after take-over')
    await p.click('#ranking .ptab[data-mode=most]'); await wait(1500)
    if (!/&mode=most$/.test((await p.getAttribute('#cta-hero', 'href')) || '')) fail('cta does not carry Most')
    // 6: docket figures count up to the database's numbers
    await p.evaluate(() => document.querySelector('.figs').scrollIntoView({ block: 'center' })); await wait(3200)
    const f = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-count]')].map((e) => [e.dataset.count, e.textContent.trim()])))
    if (f.recipes !== String(stats.recipes) || f.ingredients !== String(stats.ingredients_total)) fail('docket figures ' + JSON.stringify(f))
    // 7: leave and come back
    await p.evaluate(() => { history.pushState(null, '', '/recipes'); dispatchEvent(new PopStateEvent('popstate')) }); await wait(900)
    await p.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await wait(3500)
    const walls = await p.evaluate(() => document.querySelectorAll('#wall').length); if (walls !== 1) fail('walls after remount ' + walls)
    if (errs.length) fail('1440: ' + errs.join(' | '))
    await ctx.close()
  }
  // 5: the finder fails for the demo
  {
    const { ctx, p, errs } = await page(b, 1440)
    await p.route('**/api/recipes/finder**', (r) => r.abort())
    await p.evaluate(() => { history.pushState(null, '', '/recipes'); dispatchEvent(new PopStateEvent('popstate')) }); await wait(900)
    await p.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await wait(4000)
    const n = await p.evaluate(() => document.querySelectorAll('#ranking .st').length); if (n !== 4) fail('finder down: stubs ' + n)
    const t0 = await p.evaluate(rail); await wait(4000); const t1 = await p.evaluate(rail)
    if (t0.tapes !== t1.tapes) fail('finder down: autoplay ran')
    if (errs.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)).length) fail('finder down: ' + errs.join(' | '))
    await ctx.close()
  }
  await b.close()
  console.log(fails.length ? fails.join('\n') : 'PASS')
  process.exit(fails.length ? 1 : 0)
})()
