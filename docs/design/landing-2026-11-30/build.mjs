// Inline fonts and data into an HTML source.
//   node build.mjs <src.html> <out.html> [--content-only]
// Placeholders in the source:
//   <!--FONTS:anton,worksans--> becomes @font-face rules with base64 woff2
//   /*@DATA*/ becomes the recipe JSON
//   <!--INCLUDE:file--> becomes that file's text (relative to the source)
// --content-only strips the doctype/html/head/body shell so the Artifact host
// can wrap it; without it the file stays a full document for local capture.
import fs from 'node:fs'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const nm = path.join(here, 'fonts/node_modules')
const FONTS = {
  anton: ['Anton', '@fontsource/anton/files/anton-latin-400-normal.woff2', '400', 'normal'],
  worksans: ['Work Sans', '@fontsource-variable/work-sans/files/work-sans-latin-wght-normal.woff2', '100 900', 'normal'],
  fraunces: ['Fraunces', '@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2', '100 900', 'normal'],
  frauncesi: ['Fraunces', '@fontsource-variable/fraunces/files/fraunces-latin-full-italic.woff2', '100 900', 'italic'],
  spacemono: ['Space Mono', '@fontsource/space-mono/files/space-mono-latin-400-normal.woff2', '400', 'normal'],
  spacemonob: ['Space Mono', '@fontsource/space-mono/files/space-mono-latin-700-normal.woff2', '700', 'normal'],
  doto: ['Doto', '@fontsource-variable/doto/files/doto-latin-full-normal.woff2', '100 900', 'normal'],
  instrument: ['Instrument Sans', '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2', '400 700', 'normal'],
  sedgwick: ['Sedgwick Ave', '@fontsource/sedgwick-ave/files/sedgwick-ave-latin-400-normal.woff2', '400', 'normal'],
  marker: ['Permanent Marker', '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2', '400', 'normal'],
  stencil: ['Big Shoulders Stencil', '@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-900-normal.woff2', '900', 'normal'],
  bricolage: ['Bricolage Grotesque', '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', '200 800', 'normal'],
  caveat: ['Caveat Brush', '@fontsource/caveat-brush/files/caveat-brush-latin-400-normal.woff2', '400', 'normal'],
  schibsted: ['Schibsted Grotesk', '@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2', '400 900', 'normal'],
}

function fontCss(keys) {
  return keys.map((k) => {
    const f = FONTS[k.trim()]
    if (!f) throw new Error('unknown font ' + k)
    const b64 = fs.readFileSync(path.join(nm, f[1])).toString('base64')
    return `@font-face{font-family:'${f[0]}';src:url(data:font/woff2;base64,${b64}) format('woff2');font-weight:${f[2]};font-style:${f[3]};font-display:block}`
  }).join('\n')
}

const [src, out, ...flags] = process.argv.slice(2)
let html = fs.readFileSync(src, 'utf8')
const dir = path.dirname(src)
html = html.replace(/<!--INCLUDE:([^>]+?)-->/g, (_, f) => fs.readFileSync(path.join(dir, f.trim()), 'utf8'))
html = html.replace('<!--WALL-->', () => fs.readFileSync(path.join(dir, 'wall.js'), 'utf8'))
html = html.replace(/<!--FONTS:([^>]+?)-->/g, (_, list) => `<style>${fontCss(list.split(','))}</style>`)
html = html.replace('/*@DATA*/', () => fs.readFileSync(path.join(here, 'recipes.json'), 'utf8'))
const vi = flags.indexOf('--version')
if (html.includes('/*@VERSION*/')) {
  const list = JSON.parse(fs.readFileSync(path.join(here, 'versions.json'), 'utf8'))
  const current = vi >= 0 ? flags[vi + 1] : list[list.length - 1].id
  html = html.replace('/*@VERSION*/', () => JSON.stringify({ current, list }))
}
if (flags.includes('--content-only')) {
  html = html
    .replace(/<!doctype html>/i, '')
    .replace(/<html[^>]*>/i, '').replace(/<\/html>/i, '')
    .replace(/<head>/i, '').replace(/<\/head>/i, '')
    .replace(/<meta charset[^>]*>/i, '')
    .replace(/<meta name="viewport"[^>]*>/i, '')
    .replace(/<body[^>]*>/i, '').replace(/<\/body>/i, '')
}
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, html)
console.log(out, (html.length / 1024).toFixed(0) + ' KB')
