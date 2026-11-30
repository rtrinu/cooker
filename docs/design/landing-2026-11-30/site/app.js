// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || tweaks.motion === 'none'
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295 }
const plural = (n, one, many) => (n === 1 ? one : many)
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const title = (s) => s.replace(/’/g, "'")
// Serving sizes as the card gives them ("1-cup", "2 wraps"); some cards give none.
const sizeOf = (r) => (/[0-9½¼¾⅓⅔]/.test(r.size || '') ? r.size.replace(/-/g, ' ') : '')
const serving = (r) => (sizeOf(r) ? 'per ' + sizeOf(r) : 'per serving')

const RECIPES = DATA.recipes
const BY_SLUG = Object.fromEntries(RECIPES.map((r) => [r.slug, r]))
const EXAMPLE = ['eggs', 'rice', 'spinach', 'onion', 'garlic', 'oil', 'soy sauce', 'salt']
const STAPLES = ['chicken', 'beans', 'tomato', 'carrot', 'pasta', 'cheese', 'potato', 'corn', 'lime', 'quinoa', 'bell pepper', 'tortillas', 'cumin', 'chili powder', 'celery', 'flour']

// Words the label writer can complete to: every ingredient on every card,
// most-used first, plus the staples.
const VOCAB = (() => {
  const n = new Map()
  for (const r of RECIPES) for (const l of r.lines) for (const part of l.n.split(' and ')) n.set(part, (n.get(part) || 0) + 1)
  for (const s of [...STAPLES, ...EXAMPLE]) n.set(s, (n.get(s) || 0) + 50)
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(([w]) => w)
})()
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[m][n]
}
function closeWord(w) {
  let best = null, bd = 3
  for (const v of VOCAB) { const d = lev(w, v); if (d < bd && d <= Math.max(1, Math.floor(w.length / 4))) { bd = d; best = v } }
  return best
}

// ---------- tweaks ----------
const TWEAK_DEFAULTS = { wall: 'auto', mark: 'heat', display: 'anton', print: 'mono', hand: 'marker', motion: 'full', guides: 'off', scale: 100, density: 100, swing: 100, lamp: 100, grain: 7 }
const OPTIONS = {
  wall: [['auto', 'Auto', null], ['heat', 'Heat', '#ff7a1f'], ['tomato', 'Tomato', '#e8432b'], ['mustard', 'Mustard', '#f2b21d'], ['mint', 'Mint', '#9fd8c3'], ['night', 'Night', '#10151a']],
  mark: [['heat', 'Heat', '#ff7a1f'], ['yellow', 'Yellow', '#ffd23f'], ['pink', 'Pink', '#ff8fc7'], ['green', 'Green', '#7ee08a']],
  display: [['anton', 'Anton'], ['work', 'Work Sans']],
  print: [['mono', 'Space Mono'], ['dots', 'Dot matrix']],
  hand: [['marker', 'Marker'], ['sedgwick', 'Brush']],
  motion: [['full', 'Full'], ['calm', 'Calm'], ['none', 'None']],
  guides: [['off', 'Off'], ['on', 'Columns']],
}
const RANGES = [['scale', 'Type', 85, 120, 1, '%'], ['density', 'Spacing', 75, 130, 1, '%'], ['swing', 'Swing', 0, 200, 5, '%'], ['lamp', 'Lamps', 0, 150, 5, '%'], ['grain', 'Grain', 0, 20, 1, '']]
const MARKS = { heat: null, yellow: '#ffd23f', pink: '#ff8fc7', green: '#7ee08a' }
let tweaks = { ...TWEAK_DEFAULTS, ...store.get('cooker-tweaks', {}) }

function applyTweaks() {
  const root = document.documentElement
  const set = (k, v) => (v == null ? root.removeAttribute(k) : root.setAttribute(k, v))
  set('data-wall', tweaks.wall === 'auto' ? null : tweaks.wall)
  set('data-display', tweaks.display === 'anton' ? null : tweaks.display)
  set('data-print', tweaks.print === 'mono' ? null : tweaks.print)
  set('data-hand', tweaks.hand === 'marker' ? null : tweaks.hand)
  set('data-guides', tweaks.guides === 'on' ? '' : null)
  root.style.setProperty('--scale', tweaks.scale / 100)
  root.style.setProperty('--density', tweaks.density / 100)
  root.style.setProperty('--lamp', tweaks.lamp / 100)
  root.style.setProperty('--grain', tweaks.grain / 100)
  if (MARKS[tweaks.mark]) root.style.setProperty('--mark', MARKS[tweaks.mark]); else root.style.removeProperty('--mark')
  store.set('cooker-tweaks', tweaks)
}

// ---------- state ----------
let pantry = store.get('cooker-kitchen', null) || [...EXAMPLE]
let isExample = !store.get('cooker-kitchen', null)
let hits = []
let unmatched = []

// ---------- ticket physics ----------
// Each ticket hangs from a clip on the rail. The clip travels to its rank on
// a minimum-jerk curve (slow in, slow out) that can be re-aimed mid-move
// without a jump in speed. The paper below is a physical pendulum driven by
// the clip's acceleration: it tips back as the clip sets off and swings
// through when it stops (follow-through), then settles.
const G = 20000, KY = 240, CY = 26, DAMP = 4
const tickets = new Map()
let running = false, last = 0
let railV = 0, railPrev = null, railA = 0
function swingGain() { return (tweaks.motion === 'calm' ? 0.14 : 0.42) * (tweaks.swing / 100) }
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick) } }
const nowS = () => performance.now() / 1000
function motionAt(t, time) {
  const m = t.m
  if (!m) return { p: t.x, v: 0, a: 0 }
  const s = time - m.t0
  if (s <= 0) return { p: m.c0, v: 0, a: 0 }
  if (s >= m.T) return { p: m.p1, v: 0, a: 0, done: true }
  return {
    p: m.c0 + s * (m.c1 + s * (m.c2 + s * (m.c3 + s * (m.c4 + s * m.c5)))),
    v: m.c1 + s * (2 * m.c2 + s * (3 * m.c3 + s * (4 * m.c4 + s * 5 * m.c5))),
    a: 2 * m.c2 + s * (6 * m.c3 + s * (12 * m.c4 + s * 20 * m.c5)),
  }
}
// Move a ticket's clip to x over T seconds, starting `delay` from now,
// continuing smoothly from wherever and however fast it is moving now.
function moveTo(t, x, T, delay = 0) {
  const time = nowS()
  const st = motionAt(t, time)
  if (st.v || st.a) delay = 0 // already moving: re-aim now, never pause it
  const d = x - st.p
  t.m = { c0: st.p, c1: st.v, c2: st.a / 2,
    c3: (20 * d - 12 * st.v * T - 3 * st.a * T * T) / (2 * T ** 3),
    c4: (-30 * d + 16 * st.v * T + 3 * st.a * T * T) / (2 * T ** 4),
    c5: (12 * d - 6 * st.v * T - st.a * T * T) / (2 * T ** 5),
    T, p1: x, t0: time + delay }
  t.tx = x
}
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now
  const sl = wrap.scrollLeft
  if (railPrev != null && dt > 0) { const v = (sl - railPrev) / dt; railA = (v - railV) / dt; railV = v } else { railA = 0 }
  railPrev = sl
  const ext = Math.max(-12000, Math.min(12000, -railA * 0.5))
  let busy = Math.abs(railV) > 1
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
  const h = dt / steps
  const gain = swingGain()
  const t1 = now / 1000
  for (const t of tickets.values()) {
    for (let i = 0; i < steps; i++) {
      const st = motionAt(t, t1 - dt + (i + 1) * h)
      t.x = st.p
      if (st.done) t.m = null
      const ay = KY * (t.ty - t.y) - CY * t.vy
      t.vy += ay * h; t.y += t.vy * h
      const L = Math.max(160, t.h) * 0.66
      const al = -(G / L) * Math.sin(t.th) - DAMP * t.w + gain * ((st.a + ext * 0.5) / L) * Math.cos(t.th)
      t.w += al * h; t.th = Math.max(-0.5, Math.min(0.5, t.th + t.w * h))
    }
    t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px,0) rotate(${t.th.toFixed(4)}rad)`
    if (t.m || Math.abs(t.ty - t.y) > 0.3 || Math.abs(t.vy) > 0.5 || Math.abs(t.th) > 0.0006 || Math.abs(t.w) > 0.002) busy = true
  }
  if (busy) requestAnimationFrame(tick)
  else { running = false; railPrev = null; railV = 0 }
}

// ---------- rendering ----------
function ticketHTML(hit, i) {
  const r = hit.r
  const need = hit.need.map((l) => `<li class="need"><i>□</i><span>${esc(l.n)}</span></li>`)
  const have = hit.have.map((l) => `<li><i>✓</i><span>${esc(l.n)}</span></li>`)
  const max = 10
  let lines = [...need, ...have]
  let more = ''
  if (lines.length > max) { more = `<li class="more-lines"><i></i><span>+ ${lines.length - (max - 1)} more you have</span></li>`; lines = lines.slice(0, max - 1) }
  const buy = hit.toBuy === 0 ? '<div class="buy"><b>0</b><span>to buy. Cook it.</span></div>' : `<div class="buy"><b>${hit.toBuy}</b><span>to buy</span></div>`
  return `<div class="clip"></div><div class="tp"><div class="row"><span>No. ${String(i + 1).padStart(2, '0')}</span><span>Serves ${r.serves}</span></div><div class="rule"></div>
<h3>${esc(title(r.name))}</h3>${buy}<ul>${lines.join('')}${more}</ul>
<div class="foot"><div class="rule"></div><div class="row"><span>${Math.round(r.kcal)} kcal</span><span>${esc(serving(r))}</span></div><div class="open">Open the recipe <span aria-hidden="true">→</span></div></div></div>`
}
function emptyTicketHTML(kind) {
  const head = kind === 'none' ? 'Nothing on the rail' : 'No recipe uses these yet'
  const body = kind === 'none' ? 'Put up a label for something in your kitchen: eggs, rice, an onion.' : 'Try a staple from the labels below, or check the spelling.'
  return `<div class="clip"></div><div class="tp"><div class="row"><span>No. --</span><span>Waiting</span></div><div class="rule"></div><h3>${head}</h3><p>${body}</p></div>`
}
function slotX(i) { return 18 + i * (ticketW() + gapW()) }
function ticketW() { return Math.min(300, Math.max(232, window.innerWidth * 0.76)) }
function gapW() { return window.innerWidth < 520 ? 16 : 26 }

function renderRail(first) {
  const track = $('#track')
  const rm = reduced()
  const want = hits.length ? hits.slice(0, 30) : [null]
  const keys = want.map((h) => (h ? h.r.slug : unmatched.length ? 'empty-miss' : 'empty-none'))
  const tw = ticketW()
  // leave: a ticket that drops out of the ranking is pulled up off the rail
  const leaving = [...tickets.entries()].filter(([k]) => !k.includes(':gone') && !keys.includes(k))
  for (const [k, t] of leaving) {
    tickets.delete(k)
    if (rm) { t.el.remove(); continue }
    t.el.style.transition = 'opacity .22s ease'
    t.ty = -150; t.vy = -500; t.el.style.opacity = '0'
    t.el.style.pointerEvents = 'none'
    const gone = k + ':gone' + Math.random()
    tickets.set(gone, t)
    setTimeout(() => { t.el.remove(); tickets.delete(gone) }, 340)
  }
  let maxH = 0
  want.forEach((hit, i) => {
    const k = keys[i]
    let t = tickets.get(k)
    const fresh = !t
    if (fresh) {
      // a new ticket comes in along the rail from the right and swings as it stops
      const el = document.createElement('article')
      el.className = 'ticket'
      el.tabIndex = 0
      el.dataset.slug = k
      track.appendChild(el)
      const from = rm ? slotX(i) : slotX(i) + 460
      t = { el, x: from, tx: from, m: null, y: 0, vy: 0, ty: 0, th: 0, w: 0, h: 400 }
      el.style.transform = `translate3d(${from}px,0,0)`
      tickets.set(k, t)
      if (!rm) {
        const delay = first ? Math.min(i, 6) * 0.085 : 0.04
        el.style.opacity = '0'
        setTimeout(() => { el.style.transition = 'opacity .28s ease'; el.style.opacity = '1' }, delay * 1000)
        moveTo(t, slotX(i), 0.62, delay)
      }
    }
    const el = t.el
    el.style.setProperty('--tw', tw + 'px')
    el.classList.toggle('empty', !hit)
    el.classList.toggle('top', i === 0 && !!hit)
    const prevNeed = new Set([...el.querySelectorAll('li.need span')].map((s) => s.textContent))
    const prevBuy = el.dataset.buy
    el.innerHTML = hit ? ticketHTML(hit, i) : emptyTicketHTML(unmatched.length ? 'miss' : 'none')
    el.dataset.buy = hit ? hit.toBuy : ''
    if (!rm && !fresh && hit && prevBuy !== '' && prevBuy !== undefined && Number(prevBuy) !== hit.toBuy) {
      // the count changed: the figure rolls over and the ticket is re-pinned with a flick
      const b = el.querySelector('.buy b')
      if (b) b.classList.add(Number(prevBuy) > hit.toBuy ? 'down' : 'up')
      t.w += (Number(prevBuy) > hit.toBuy ? -1 : 1) * 1.1 * (tweaks.swing / 100)
    }
    el.setAttribute('aria-label', hit ? `${title(hit.r.name)}. ${hit.toBuy === 0 ? 'Nothing' : hit.toBuy} to buy. Open the recipe.` : 'No recipes yet')
    el.setAttribute('role', hit ? 'button' : 'note')
    if (!rm && !fresh) for (const li of el.querySelectorAll('li.need')) {
      if (!prevNeed.has(li.querySelector('span').textContent)) { li.style.setProperty('--hl', 0); requestAnimationFrame(() => requestAnimationFrame(() => li.style.setProperty('--hl', 1))) }
    }
    t.h = el.offsetHeight
    maxH = Math.max(maxH, t.h)
    const nx = slotX(i)
    if (rm) { t.x = t.tx = nx; t.m = null; t.y = t.ty = 0; t.th = t.w = 0; el.style.transform = `translate3d(${nx}px,0,0)` }
    else if (!fresh && t.tx !== nx) {
      // A ticket moving up the ranks is lifted and carried over the others;
      // one moving down stays on the rail and slides behind it.
      const T = 0.42 + Math.min(0.4, Math.abs(nx - t.x) / 3000)
      const up = nx < t.x
      moveTo(t, nx, T, up ? 0 : Math.min(i, 8) * 0.03)
      el.style.zIndex = up ? 3 : 1
      if (up) {
        t.ty = -20
        clearTimeout(t.drop)
        t.drop = setTimeout(() => { t.ty = 0; el.style.zIndex = '' ; wake() }, T * 820)
      }
    }
  })
  const track_w = slotX(want.length) + 40
  track.style.width = track_w + 'px'
  track.style.setProperty('--rail-h', maxH + 70 + 'px')
  track.style.height = maxH + 70 + 'px'
  // snap points, one per ticket, so a swipe lands on a ticket
  track.querySelectorAll('.snap').forEach((s) => s.remove())
  want.forEach((_, i) => { const s = document.createElement('i'); s.className = 'snap'; s.style.left = slotX(i) - 18 + 'px'; track.appendChild(s) })
  if (!rm) wake()
  railButtons()
}

function renderLabels() {
  const box = $('#labels')
  const writer = $('#writer')
  box.querySelectorAll('.tape').forEach((t) => t.remove())
  const idle = new Set(unmatched.map((u) => u.toLowerCase()))
  for (const item of pantry) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'tape' + (idle.has(item.toLowerCase()) ? ' idle' : '')
    b.style.setProperty('--r', ((hash(item) - 0.5) * 5).toFixed(2) + 'deg')
    b.dataset.item = item
    b.innerHTML = `<span>${esc(item)}</span><span class="x" aria-hidden="true">×</span>`
    b.setAttribute('aria-label', `${item}, in your kitchen. Take it down.`)
    if (idle.has(item.toLowerCase())) b.dataset.note = 'no recipe uses this yet'
    box.insertBefore(b, writer)
  }
  $('#k-count').textContent = `${pantry.length} ${plural(pantry.length, 'label', 'labels')}`
  const st = $('#staples')
  const have = new Set(pantry.map((p) => p.toLowerCase()))
  st.innerHTML = STAPLES.filter((s) => !have.has(s)).slice(0, 6).map((s) => `<button type="button" class="tape" data-add="${esc(s)}" style="--r:${((hash(s) - 0.5) * 4).toFixed(2)}deg" aria-label="Put up ${esc(s)}">+ ${esc(s)}</button>`).join('')
  const h = hintText()
  if (typeof h === 'string') $('#hint').textContent = h; else $('#hint').innerHTML = h.html
}
function hintText() {
  if (!pantry.length) return 'Write what you have, one label at a time. Enter puts it up.'
  if (unmatched.length) {
    const w = unmatched[0]
    const c = closeWord(w.toLowerCase())
    return c && c !== w.toLowerCase() ? { html: `No recipe uses “${esc(w)}”. Did you mean <button type="button" data-swap="${esc(w)}" data-to="${esc(c)}">${esc(c)}</button>?` } : `No recipe in this preview uses “${w}” yet.`
  }
  return isExample ? 'Example kitchen. Tap a label to take it down, or write your own.' : 'Tap a label to take it down. Tab finishes a word.'
}

function renderTally() {
  const rows = hits.slice(0, 8)
  if (!rows.length) { $('#tally').innerHTML = '<p class="trow" style="cursor:default">Put up a label and the rail fills in here.</p>'; return }
  $('#tally').innerHTML = rows.map((h, i) => {
    const cells = h.have.map(() => '<i class="h"></i>').join('') + h.need.map(() => '<i class="n"></i>').join('')
    const tb = h.toBuy === 0 ? 'nothing to buy' : `${h.toBuy} to buy`
    return `<button type="button" class="trow${i === 0 ? ' lead-row' : ''}" data-open="${h.r.slug}"><span class="tno">${String(i + 1).padStart(2, '0')}</span><span class="tname">${esc(title(h.r.name))}</span><span class="cells" aria-label="${h.have.length} of ${h.r.lines.length} ingredients in your kitchen">${cells}</span><span class="tb"><span>${tb}</span></span></button>`
  }).join('')
}

function renderNow() {
  const h = hits[0]
  const n = pantry.length
  if (!n) { $('#now').textContent = 'Nothing in your kitchen yet, so the rail is empty.'; return }
  if (!h) { $('#now').textContent = `With ${n} ${plural(n, 'label', 'labels')} up, no recipe in this preview matches yet.`; return }
  const needs = h.need.map((l) => l.n)
  const list = needs.length === 0 ? 'nothing at all' : needs.length === 1 ? needs[0] : needs.length === 2 ? needs.join(' and ') : `${needs.length} things, starting with ${needs[0]}`
  $('#now').innerHTML = `With your ${n} ${plural(n, 'label', 'labels')}, ${hits.length} ${plural(hits.length, 'recipe makes', 'recipes make')} the rail. <b>${esc(title(h.r.name))}</b> leads: it needs ${esc(list)}.`
}

function renderPanel() {
  const r = hits[0] ? hits[0].r : BY_SLUG['stir-fried-green-rice-eggs-and-ham-turkey-ham'] || RECIPES[0]
  $('#panel').innerHTML = `<h3>${esc(title(r.name))}</h3><div class="fact" style="border:0;padding-top:0">Per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}</div>
<div class="fact big"><span>Calories</span><span>${Math.round(r.kcal)}</span></div>
<div class="fact"><span>Protein</span><b>${r.protein} g</b></div><div class="fact"><span>Carbohydrate</span><b>${r.carbs} g</b></div>
<div class="fact"><span>Fat</span><b>${r.fat} g</b></div><div class="fact"><span>Fiber</span><b>${r.fiber} g</b></div>
<div class="fact gap"><span>Sodium</span><span>not on the card</span></div><div class="fact gap"><span>Sugars</span><span>not on the card</span></div>
<p class="src">Printed on the USDA Team Nutrition card for this recipe. Public domain.</p>`
}

function renderPeek() {
  const h = hits[0]
  $('#peek-name').textContent = h ? title(h.r.name) : 'Nothing on the rail yet'
  $('#peek-buy').textContent = h ? (h.toBuy === 0 ? 'nothing to buy' : `${h.toBuy} to buy`) : ''
  $('#peek-buy').hidden = !h
}

let liveT
function announce() {
  clearTimeout(liveT)
  liveT = setTimeout(() => {
    const h = hits[0]
    $('#live').textContent = h ? `Closest: ${title(h.r.name)}, ${h.toBuy === 0 ? 'nothing' : h.toBuy} to buy. ${hits.length} recipes on the rail.` : 'No recipes on the rail.'
  }, 400)
}

function update(first) {
  const res = findRecipes(RECIPES, pantry)
  hits = res.hits
  unmatched = res.unmatched
  $('#r-count').textContent = hits.length ? `· ${hits.length} ${plural(hits.length, 'recipe', 'recipes')}` : ''
  renderLabels()
  renderRail(first)
  renderTally()
  renderNow()
  renderPanel()
  renderPeek()
  placeLamps()
  if (!first) announce()
  store.set('cooker-kitchen', isExample ? null : pantry)
}

// ---------- the kitchen labels ----------
function addItems(text) {
  const items = text.split(',').map((s) => s.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean)
  if (!items.length) return false
  if (isExample) isExample = false
  const added = []
  for (const it of items) if (!pantry.some((p) => p.toLowerCase() === it)) { pantry.push(it); added.push(it) }
  update()
  if (!reduced()) for (const it of added) { const el = [...document.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === it); if (el) el.classList.add('sticking') }
  return true
}
function removeItem(item, el) {
  if (isExample) isExample = false
  const go = () => { pantry = pantry.filter((p) => p !== item); update() }
  if (reduced() || !el) return go()
  el.classList.add('peeling')
  setTimeout(go, 260)
}
const input = $('#add')
function ghost() {
  const v = input.value
  const g = $('#ghost')
  const last = v.split(',').pop().trimStart()
  if (!last || last.length < 2) { g.textContent = ''; g.dataset.word = ''; return }
  const w = VOCAB.find((x) => x.startsWith(last.toLowerCase()) && x !== last.toLowerCase())
  g.dataset.word = w || ''
  g.innerHTML = w ? `<b>${esc(v)}</b>${esc(w.slice(last.length))}` : ''
}
input.addEventListener('input', ghost)
input.addEventListener('keydown', (e) => {
  const g = $('#ghost')
  if ((e.key === 'Tab' || e.key === 'ArrowRight') && g.dataset.word && input.selectionStart === input.value.length) {
    e.preventDefault()
    const parts = input.value.split(',')
    parts[parts.length - 1] = (parts.length > 1 ? ' ' : '') + g.dataset.word
    input.value = parts.join(',')
    ghost()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    if (addItems(input.value)) { input.value = ''; ghost() }
  } else if (e.key === 'Backspace' && !input.value && pantry.length) {
    const lastItem = pantry[pantry.length - 1]
    removeItem(lastItem, [...document.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === lastItem))
  } else if (e.key === 'Escape') { input.value = ''; ghost(); input.blur() }
})
input.addEventListener('blur', () => { if (input.value.trim()) { addItems(input.value); input.value = ''; ghost() } })
$('#labels').addEventListener('click', (e) => {
  const t = e.target.closest('.tape')
  if (t && t.dataset.item) removeItem(t.dataset.item, t)
})
$('#staples').addEventListener('click', (e) => {
  const t = e.target.closest('[data-add]')
  if (t) addItems(t.dataset.add)
})
$('#hint').addEventListener('click', (e) => {
  const b = e.target.closest('[data-swap]')
  if (!b) return
  pantry = pantry.map((p) => (p === b.dataset.swap ? b.dataset.to : p))
  isExample = false
  update()
})

// ---------- the rail ----------
const wrap = $('#rail-wrap')
function railButtons() {
  const max = wrap.scrollWidth - wrap.clientWidth - 2
  $('#prev').disabled = wrap.scrollLeft <= 2
  $('#next').disabled = wrap.scrollLeft >= max
}
wrap.addEventListener('scroll', () => { railButtons(); if (!reduced()) wake() }, { passive: true })
$('#prev').addEventListener('click', () => wrap.scrollBy({ left: -(ticketW() + gapW()), behavior: reduced() ? 'auto' : 'smooth' }))
$('#next').addEventListener('click', () => wrap.scrollBy({ left: ticketW() + gapW(), behavior: reduced() ? 'auto' : 'smooth' }))
wrap.addEventListener('keydown', (e) => {
  if (e.target !== wrap) return
  if (e.key === 'ArrowRight') { e.preventDefault(); $('#next').click() }
  if (e.key === 'ArrowLeft') { e.preventDefault(); $('#prev').click() }
})
// brushing a ticket with the pointer nudges it, as paper would
let px = null
wrap.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || reduced()) return
  const dx = px == null ? 0 : e.clientX - px
  px = e.clientX
  const el = e.target.closest('.ticket')
  if (!el || !dx) return
  const t = tickets.get(el.dataset.slug)
  if (t) { t.w -= dx * 0.004 * (tweaks.swing / 100); wake() }
})
wrap.addEventListener('pointerleave', () => { px = null })
// grab the rail with a mouse and throw it: it coasts, and the tickets swing
let drag = null, dragged = false, coastV = 0
wrap.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  drag = { x: e.clientX, sl: wrap.scrollLeft, t: performance.now(), lx: e.clientX }
  dragged = false
  coastV = 0
})
window.addEventListener('pointermove', (e) => {
  if (!drag) return
  const dx = e.clientX - drag.x
  if (!dragged && Math.abs(dx) > 6) { dragged = true; wrap.style.scrollSnapType = 'none'; wrap.style.cursor = 'grabbing'; try { wrap.setPointerCapture(e.pointerId) } catch {} }
  if (dragged) {
    const now = performance.now()
    const dt = Math.max(1, now - drag.t)
    coastV = 0.8 * coastV + 0.2 * (-(e.clientX - drag.lx) / dt) * 1000
    drag.t = now; drag.lx = e.clientX
    wrap.scrollLeft = drag.sl - dx
  }
})
window.addEventListener('pointerup', () => {
  if (!drag) return
  drag = null
  wrap.style.cursor = ''
  if (!dragged) return
  let v = reduced() ? 0 : coastV, last = performance.now()
  const coast = (now) => {
    const dt = (now - last) / 1000; last = now
    v *= Math.pow(0.04, dt)
    wrap.scrollLeft += v * dt
    if (Math.abs(v) > 20) requestAnimationFrame(coast)
    else wrap.style.scrollSnapType = ''
  }
  requestAnimationFrame(coast)
})
$('#track').addEventListener('click', (e) => {
  if (dragged) { dragged = false; return }
  const el = e.target.closest('.ticket')
  if (el && BY_SLUG[el.dataset.slug]) openSheet(el.dataset.slug)
})
$('#track').addEventListener('keydown', (e) => {
  const el = e.target.closest('.ticket')
  if (el && (e.key === 'Enter' || e.key === ' ') && BY_SLUG[el.dataset.slug]) { e.preventDefault(); openSheet(el.dataset.slug) }
})
$('#tally').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openSheet(b.dataset.open) })

// One heat lamp hangs over the closest ticket, as it would over a plate at the pass.
function lampSVG() {
  return `<svg viewBox="0 0 150 230" aria-hidden="true"><line x1="75" y1="-900" x2="75" y2="112" stroke="#050f16" stroke-width="2"/><rect x="66" y="104" width="18" height="16" rx="3" fill="#050f16"/>
<path d="M58 118 h34 l40 76 q-57 14 -114 0z" fill="#050f16"/><path d="M62 122 h10 l-30 68 q-8 -1 -16 -3z" fill="#fff" opacity=".12"/>
<ellipse cx="75" cy="193" rx="57" ry="9" fill="#2a1a10"/><ellipse cx="75" cy="194" rx="46" ry="6.5" fill="#ffe2b8"/><ellipse cx="75" cy="194" rx="28" ry="4" fill="#fff"/></svg>`
}
function placeLamps() {
  const box = $('#lamps')
  if (!box.children.length) box.innerHTML = `<div class="beam"></div><div class="lamp">${lampSVG()}</div>`
  const pass = $('#top').getBoundingClientRect()
  const w = wrap.getBoundingClientRect()
  const cx = w.left - pass.left + slotX(0) + ticketW() / 2
  const railTop = w.top - pass.top
  const lamp = box.querySelector('.lamp')
  const scale = 210 / 150
  lamp.style.left = cx - 105 + 'px'
  lamp.style.top = railTop - 194 * scale - 58 + 'px'
  const beam = box.querySelector('.beam')
  beam.style.left = cx + 'px'
  beam.style.top = railTop - 64 + 'px'
  $('#top').style.setProperty('--lamp-x', cx + 'px')
}

// phone bar: the top ticket, while the rail is off screen and the kitchen isn't
let railSeen = true, kitchenSeen = true
new IntersectionObserver((es) => { for (const e of es) { if (e.target.id === 'rail-wrap') railSeen = e.isIntersecting; else kitchenSeen = e.isIntersecting } $('#peek').classList.toggle('on', !railSeen && kitchenSeen && hits.length > 0) }, { threshold: 0.05 }).observe(wrap)
new IntersectionObserver((es) => { for (const e of es) kitchenSeen = e.isIntersecting; $('#peek').classList.toggle('on', !railSeen && kitchenSeen && hits.length > 0) }, { threshold: 0 }).observe($('#kitchen'))
$('#peek').addEventListener('click', () => { wrap.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }) })

// ---------- recipe sheet ----------
let lastFocus = null
function openSheet(slug) {
  const r = BY_SLUG[slug]
  if (!r) return
  const hit = hits.find((h) => h.r.slug === slug)
  const need = hit ? hit.need : r.lines
  const have = hit ? hit.have : []
  const buyText = need.map((l) => l.n).join('\n')
  $('#sh-body').innerHTML = `<p style="margin-top:8px">${hit ? `No. ${String(hits.indexOf(hit) + 1).padStart(2, '0')} on your rail` : 'Not on your rail yet'} · serves ${r.serves}</p>
<h2 id="sh-title">${esc(title(r.name))}</h2>
<h3>${need.length ? `To buy (${need.length})` : 'To buy'}</h3>
<ul>${need.length ? need.map((l) => `<li class="need"><i>□</i><span>${esc(l.n)}</span></li>`).join('') : '<li><i>✓</i><span>Nothing. You have everything on the card.</span></li>'}</ul>
${need.length ? '<button type="button" class="copy" id="copy">Copy the list</button>' : ''}
${have.length ? `<h3>In your kitchen (${have.length})</h3><ul>${have.map((l) => `<li><i>✓</i><span>${esc(l.n)}</span></li>`).join('')}</ul>` : ''}
<h3>Nutrition per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}</h3>
<div class="facts"><div><b>${Math.round(r.kcal)}</b><span>kcal</span></div><div><b>${r.protein}</b><span>g protein</span></div><div><b>${r.carbs}</b><span>g carbs</span></div><div><b>${r.fat}</b><span>g fat</span></div><div><b>${r.fiber}</b><span>g fiber</span></div></div>
<p class="src">Recipe and nutrition panel: ${esc(DATA.meta.attribution)} Method and amounts are on <a href="${esc(r.url)}" rel="noopener">the original card ↗</a></p>`
  const copy = $('#copy')
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(buyText); copy.textContent = 'Copied' } catch { copy.textContent = 'Select the list to copy it' }
  })
  lastFocus = document.activeElement
  $('#sheet').inert = false
  $('#sheet').classList.add('on')
  $('#scrim').classList.add('on')
  $('#sheet').scrollTop = 0
  setTimeout(() => $('#sh-close').focus(), 30)
  try { history.replaceState(null, '', '#r-' + slug) } catch {}
}
function closeSheet() {
  $('#sheet').classList.remove('on')
  $('#scrim').classList.remove('on')
  $('#sheet').inert = true
  try { history.replaceState(null, '', location.pathname + location.search) } catch {}
  if (lastFocus) lastFocus.focus({ preventScroll: true })
}
$('#sh-close').addEventListener('click', closeSheet)
$('#scrim').addEventListener('click', closeSheet)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('#sheet').classList.contains('on')) closeSheet(); else if ($('#tw').classList.contains('on')) toggleTweaks(false) }
  if (e.key === 'Tab' && $('#sheet').classList.contains('on')) {
    const f = [...$('#sheet').querySelectorAll('button,a,[tabindex]')].filter((x) => !x.disabled)
    if (!f.length) return
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  }
})
function routeHash() {
  const m = location.hash.match(/^#r-([a-z0-9-]+)$/)
  if (m && BY_SLUG[m[1]]) openSheet(m[1])
}
window.addEventListener('hashchange', routeHash)

// ---------- tweak panel ----------
function buildTweaks() {
  for (const seg of document.querySelectorAll('.tw .seg')) {
    const key = seg.dataset.key
    seg.innerHTML = OPTIONS[key].map(([v, label, sw]) => `<label><input type="radio" name="tw-${key}" value="${v}" id="tw-${key}-${v}"${tweaks[key] === v ? ' checked' : ''}><span>${sw ? `<i class="sw" style="background:${sw}"></i>` : ''}${label}</span></label>`).join('')
  }
  $('#ranges').innerHTML = RANGES.map(([k, label, min, max, step, unit]) => `<div class="range"><label for="tw-${k}">${label}</label><input type="range" id="tw-${k}" min="${min}" max="${max}" step="${step}" value="${tweaks[k]}"><output for="tw-${k}">${tweaks[k]}${unit}</output></div>`).join('')
  const latest = VERSION.list[VERSION.list.length - 1].id
  $('#vers').innerHTML = VERSION.list.map((v) => `<a href="${v.id === latest ? 'index.html' : v.href}"${v.id === VERSION.current ? ' aria-current="page"' : ''}><b>${v.id}</b><small>${esc(v.note)}</small><em>${v.score == null ? 'not scored' : v.score.toFixed(2)}</em></a>`).join('') +
    '<a class="dirs" href="directions.html"><b>A·B·C</b><small>The three directions drawn before v1</small><em></em></a>'
}
$('#tw').addEventListener('change', (e) => {
  const i = e.target
  if (i.type === 'radio') { tweaks[i.name.slice(3)] = i.value; applyTweaks(); afterTweak() }
})
$('#tw').addEventListener('input', (e) => {
  const i = e.target
  if (i.type !== 'range') return
  const k = i.id.slice(3)
  tweaks[k] = Number(i.value)
  const r = RANGES.find((x) => x[0] === k)
  i.nextElementSibling.textContent = i.value + r[5]
  applyTweaks()
  if (k === 'scale' || k === 'density') afterTweak()
  if (k === 'swing') for (const t of tickets.values()) { t.w += 0.6 * (tweaks.swing / 100); wake() }
})
let afterT
function afterTweak() { clearTimeout(afterT); afterT = setTimeout(() => { renderRail(false); placeLamps() }, 60) }
function toggleTweaks(on) {
  const tw = $('#tw')
  tw.classList.toggle('on', on)
  tw.inert = !on
  $('#tw-btn').setAttribute('aria-expanded', String(on))
  if (on) setTimeout(() => tw.querySelector('input:checked,button')?.focus(), 30)
  else $('#tw-btn').focus()
}
$('#tw-btn').addEventListener('click', () => toggleTweaks(!$('#tw').classList.contains('on')))
$('#tw-close').addEventListener('click', () => toggleTweaks(false))
$('#tw-reset').addEventListener('click', () => { tweaks = { ...TWEAK_DEFAULTS }; applyTweaks(); buildTweaks(); afterTweak() })
$('#tw-kitchen').addEventListener('click', () => { pantry = [...EXAMPLE]; isExample = true; update() })

// ---------- close: write a label here, see it go up on the wall ----------
$('#close-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const field = $('#close-add')
  const v = field.value.trim()
  field.value = ''
  $('#top').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' })
  setTimeout(() => {
    if (v) addItems(v)
    else input.focus({ preventScroll: true })
  }, reduced() ? 0 : 650)
})

// ---------- boot ----------
function start(saved) {
  if (saved && Array.isArray(saved.pantry)) { pantry = saved.pantry; isExample = !!saved.isExample }
  applyTweaks()
  buildTweaks()
  $('#n-recipes').textContent = RECIPES.length
  $('#n-recipes-2').textContent = RECIPES.length
  update(true)
  routeHash()
  let rw = window.innerWidth
  window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - rw) > 2) { rw = window.innerWidth; renderRail(false) } placeLamps() })
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { renderRail(false); placeLamps() })
  window.claude?.hot?.snapshot?.(() => ({ pantry, isExample }))
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {})
