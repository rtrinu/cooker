const { chromium } = require('playwright')
;(async () => { const b = await chromium.launch(); const errs = []
 for (const w of [1440, 390]) { const p = await (await b.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 } })).newPage()
  p.on('pageerror', e => errs.push(e.message))
  await p.goto(process.argv[2]); await p.waitForTimeout(2500)
  const top = await p.evaluate(() => document.querySelector('#flip').getBoundingClientRect().top + scrollY)
  const H = w > 500 ? 900 : 844
  for (const [i, f] of [[1, 0.95], [2, 0.7], [3, 0.35]].entries()) { await p.evaluate(y => scrollTo(0, y), top - H * f[1]); await p.waitForTimeout(900); await p.screenshot({ path: `${process.argv[3]}/flip-${w}-${f[0]}.png` }) }
  const end = await p.evaluate(() => document.body.scrollHeight); await p.evaluate(y => scrollTo(0, y), end - H - 300); await p.waitForTimeout(1200); await p.screenshot({ path: `${process.argv[3]}/close-${w}.png` })
 }
 await b.close(); console.log(errs.join('\n') || 'no errors') })()
