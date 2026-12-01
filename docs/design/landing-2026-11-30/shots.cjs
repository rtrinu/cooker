// node shots.cjs <url> <outDir> : real-time stills and states (the WebGL wall
// redraws as it does for a visitor), plus stitched full pages.
const { chromium } = require('playwright')
const fs = require('fs')
;(async () => {
  const [url, out] = process.argv.slice(2)
  const mk = (d) => fs.mkdirSync(`${out}/${d}`, { recursive: true })
  const b = await chromium.launch()
  const logs = []
  async function shot(dir, w, opts = {}) {
    mk(dir)
    const ctx = await b.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: opts.reduced ? 'reduce' : 'no-preference' })
    const p = await ctx.newPage()
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) logs.push(`[${dir} ${w}] ${m.type()}: ${m.text()}`) })
    p.on('pageerror', (e) => logs.push(`[${dir} ${w}] pageerror: ${e.message}`))
    await p.goto(url); await p.waitForTimeout(3200)
    if (opts.before) { await p.evaluate(opts.before); await p.waitForTimeout(opts.wait || 1500) }
    await p.screenshot({ path: `${out}/${dir}/${w}-${opts.dark ? 'dark' : 'light'}.png` })
    await ctx.close()
  }
  for (const w of [360, 390, 768, 1024, 1280, 1440, 1920]) await shot('stills', w)
  for (const w of [390, 1440]) await shot('dark', w, { dark: true })
  for (const w of [390, 1440]) await shot('sheet', w, { before: 'document.querySelector(".ticket .open").click()' })
  await shot('empty', 1440, { before: 'document.querySelectorAll("#labels .tape").forEach(t=>t.click())', wait: 2500 })
  await shot('typo', 1440, { before: 'const i=document.querySelector("#add");i.focus();i.value="spinch";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));i.value="lent";i.dispatchEvent(new Event("input"));i.focus()' })
  for (const w of [390, 1440]) await shot('ready', w, { before: 'document.querySelector(".ticket [data-got]").click();setTimeout(()=>document.querySelector(".ticket [data-got]").click(),300)', wait: 3000 })
  await shot('reduced', 390, { reduced: true })
  await b.close()
  fs.writeFileSync(`${out}/console.txt`, logs.join('\n') || 'clean')
  console.log('console:', logs.length ? logs.join('\n') : 'clean')
})()
