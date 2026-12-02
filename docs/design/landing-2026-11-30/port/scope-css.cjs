// node scope-css.cjs <in.css> <out.css>
// Scope the landing stylesheet to `.landing` so it can live in the app:
// :root / html / body become the landing root, everything else nests in it.
const fs = require('fs')
const postcss = require(process.env.POSTCSS || 'postcss')
const [src, out] = process.argv.slice(2)
const S = '.landing'
let css = fs.readFileSync(src, 'utf8')
// the fonts as the app's packages name them
css = css
  .replaceAll("'Big Shoulders Stencil'", "'Big Shoulders Stencil Display'")
  .replaceAll("'Bricolage Grotesque'", "'Bricolage Grotesque Variable'")
  .replaceAll("'Doto'", "'Doto Variable'")
  .replaceAll("'Work Sans'", "'Work Sans Variable'")
  .replaceAll("'Fraunces'", "'Fraunces Variable'")
function scope(sel) {
  sel = sel.trim()
  if (/^(:root|html|body)\b/.test(sel)) return sel.replace(/^(:root|html|body)/, S)
  if (/^\*/.test(sel)) return `${S} ${sel}`
  return `${S} ${sel}`
}
const root = postcss.parse(css)
root.walkRules((rule) => {
  let p = rule.parent
  while (p && p.type !== 'root') { if (p.type === 'atrule' && /keyframes$/.test(p.name)) return; p = p.parent }
  rule.selectors = rule.selectors.map(scope)
})
fs.writeFileSync(out, '/* Generated from docs/design/landing-2026-11-30/site/app.css by scoping every rule to .landing. */\n' + root.toString())
console.log('scoped', root.nodes.length, 'top-level nodes')
