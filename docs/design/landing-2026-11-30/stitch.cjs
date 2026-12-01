// node stitch.cjs <url> <width> <out.png> : scroll one screen at a time and stitch,
// so fixed layers (the WebGL wall) are captured as a visitor sees them.
const { chromium } = require('playwright')
const sharp = require('/root/.claude/skills/unreasonable-craft/scripts/node_modules/sharp')
;(async () => {
  const [url, w, out] = process.argv.slice(2)
  const W = Number(w), H = W < 768 ? 844 : 900
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: W, height: H } })
  await p.goto(url); await p.waitForTimeout(3500)
  await p.addStyleTag({ content: '.peek{display:none!important}' })
  const total = await p.evaluate(() => document.documentElement.scrollHeight)
  const parts = []
  for (let y = 0; y < total; y += H) {
    await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(350)
    const real = await p.evaluate(() => scrollY)
    parts.push({ buf: await p.screenshot(), top: real })
  }
  await b.close()
  await sharp({ create: { width: W, height: total, channels: 3, background: '#000' } }).composite(parts.map((x) => ({ input: x.buf, left: 0, top: x.top }))).png().toFile(out)
  const m = await sharp(out).metadata(); const step = W > 1000 ? 1300 : 1700; const n = Math.ceil(m.height / step)
  for (let i = 0; i < n; i++) await sharp(out).extract({ left: 0, top: i * step, width: W, height: Math.min(step, m.height - i * step) }).toFile(out.replace('.png', '-part' + (i + 1) + '.png'))
  console.log(out, total, n)
})()
