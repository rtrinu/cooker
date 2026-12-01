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
const EXAMPLE = ['olive oil', 'garlic', 'onion', 'paprika', 'cumin', 'spinach', 'chickpeas', 'tomatoes', 'chicken stock', 'salt', 'black pepper']
const STAPLES = ['golden raisins', 'red wine vinegar', 'eggs', 'rice', 'chicken', 'black beans', 'pasta', 'carrots', 'sweet potatoes', 'cheese', 'lentils', 'quinoa', 'corn', 'lime', 'tortillas', 'celery']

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
const TWEAK_DEFAULTS = { wall: 'auto', mark: 'heat', display: 'stencil', print: 'mono', hand: 'caveat', motion: 'full', guides: 'off', scale: 100, density: 100, swing: 100, lamp: 100, grain: 7 }
const OPTIONS = {
  wall: [['auto', 'Auto', null], ['heat', 'Heat', '#ff7a1f'], ['tomato', 'Tomato', '#e8432b'], ['mustard', 'Mustard', '#f2b21d'], ['mint', 'Mint', '#9fd8c3'], ['night', 'Night', '#10151a']],
  mark: [['heat', 'Heat', '#ff7a1f'], ['yellow', 'Yellow', '#ffd23f'], ['pink', 'Pink', '#ff8fc7'], ['green', 'Green', '#7ee08a']],
  display: [['stencil', 'Stencil'], ['anton', 'Anton'], ['work', 'Work Sans']],
  print: [['mono', 'Space Mono'], ['dots', 'Dot matrix']],
  hand: [['caveat', 'Grease pencil'], ['marker', 'Marker']],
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
function swingGain() { return (tweaks.motion === 'calm' ? 0.12 : 0.36) * (tweaks.swing / 100) }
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
      if (t.hold && t1 - dt + (i + 1) * h >= t.hold && t.el.style.opacity === '0') { t.el.style.transition = 'opacity .18s ease'; t.el.style.opacity = '1' }
      if (!t.hold || t1 - dt + (i + 1) * h >= t.hold) {
        const ay = KY * (t.ty - t.y) - CY * t.vy
        t.vy += ay * h; t.y += t.vy * h
      }
      const L = Math.max(160, t.h) * 0.66
      const al = -(G / L) * Math.sin(t.th) - (DAMP + (t.calm && t1 > t.calm && t1 < t.calm + 2.5 ? 5 : 0)) * t.w + gain * ((st.a + ext * 0.5) / L) * Math.cos(t.th)
      t.w += al * h; t.th = Math.max(-0.5, Math.min(0.5, t.th + t.w * h))
    }
    t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px,0) rotate(${t.th.toFixed(4)}rad)`
    if (t.m || (t.hold && t1 < t.hold) || Math.abs(t.ty - t.y) > 0.3 || Math.abs(t.vy) > 0.5 || Math.abs(t.th) > 0.0006 || Math.abs(t.w) > 0.002) busy = true
  }
  if (typeof Wall !== 'undefined') Wall.draw()
  if (busy) requestAnimationFrame(tick)
  else { running = false; railPrev = null; railV = 0 }
}

// ---------- rendering ----------
const no2 = (i) => String(i + 1).padStart(2, '0')
const justGot = new Set()
function ticketHTML(hit, i, no) {
  const r = hit.r
  const need = hit.need.map((l) => `<li class="need"><button type="button" class="got" data-got="${esc(l.n)}" aria-label="I have ${esc(l.n)}"><i>□</i><span>${esc(l.n)}</span></button></li>`)
  const haveSorted = [...hit.have].sort((a, b) => (justGot.has(b.n) ? 1 : 0) - (justGot.has(a.n) ? 1 : 0))
  const have = haveSorted.map((l) => `<li${justGot.has(l.n) ? ' class="got-now"' : ''}><i>✓</i><span>${esc(l.n)}</span></li>`)
  const max = 10
  let lines = [...need, ...have]
  let more = ''
  if (lines.length > max) { more = `<li class="more-lines"><i></i><span>+ ${lines.length - (max - 1)} more you have</span></li>`; lines = lines.slice(0, max - 1) }
  const buy = hit.toBuy === 0 ? '<div class="buy ready"><b>0</b><span>to buy</span><span class="stamp-ready" aria-hidden="true">Ready</span></div>' : `<div class="buy"><b>${hit.toBuy}</b><span>to buy</span></div>`
  return `<div class="clip"></div><div class="tp"><div class="row"><span class="no">No ${no2(no)}</span><span>Serves ${r.serves}</span></div><div class="rule"></div>
<h3>${esc(title(r.name))}</h3>${buy}<ul>${lines.join('')}${more}</ul>
<div class="foot"><div class="rule"></div><div class="row"><span>${Math.round(r.kcal)} kcal a serving</span><span>${sizeOf(r) ? esc(sizeOf(r)) : 'size not given'}</span></div><button type="button" class="open${hit.toBuy === 0 ? ' go' : ''}" data-open="${r.slug}">${hit.toBuy === 0 ? 'Cook it: open the recipe' : 'Open the recipe'} <span aria-hidden="true">→</span></button></div></div>`
}
function emptyTicketHTML(kind) {
  const head = kind === 'none' ? 'Nothing on the rail' : 'No recipe uses these yet'
  const body = kind === 'none' ? 'Put up a label for something in your kitchen: eggs, rice, an onion.' : 'Try a staple from the labels, or check the spelling.'
  return `<div class="clip"></div><div class="tp"><div class="row"><span>No --</span><span>Waiting</span></div><div class="rule"></div><h3>${head}</h3><p>${body}</p></div>`
}
// Room on the left of the rail so the first ticket can swing without being cut.
const PAD = () => (window.innerWidth < 520 ? 28 : 80)
function slotX(i) { return PAD() + i * (ticketW() + gapW()) }
function ticketW() { return Math.min(300, Math.max(232, window.innerWidth * 0.74)) }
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
    t.el.style.transition = 'opacity .2s ease .12s'
    t.ty = -170; t.vy = -600; t.el.style.opacity = '0'
    t.el.style.pointerEvents = 'none'
    const gone = k + ':gone' + Math.random()
    tickets.set(gone, t)
    setTimeout(() => { t.el.remove(); tickets.delete(gone); if (typeof Wall !== 'undefined') Wall.draw() }, 380)
  }
  let maxH = 0
  const edge = wrap.scrollLeft + wrap.clientWidth
  want.forEach((hit, i) => {
    const k = keys[i]
    let t = tickets.get(k)
    const fresh = !t
    const nx = slotX(i)
    if (fresh) {
      // a new ticket comes in along the rail from beyond the right edge, fully
      // opaque paper, and swings as it stops
      const el = document.createElement('article')
      el.className = 'ticket'
      el.dataset.slug = k
      track.appendChild(el)
      let t0
      if (first && !rm) {
        // on load each ticket drops onto its hook from behind the rail and swings to rest
        t0 = { x: nx, y: -(1000 + i * 40), th: (hash(k) - 0.5) * 0.5 }
      } else {
        const from = rm ? nx : Math.max(nx + 320, edge + 40 + i * 24)
        t0 = { x: from, y: 0, th: 0 }
      }
      t = { el, x: t0.x, tx: t0.x, m: null, y: t0.y, vy: 0, ty: 0, th: t0.th, w: 0, h: 400, no: i, hold: 0 }
      el.style.transform = `translate3d(${t0.x}px,${t0.y}px,0) rotate(${t0.th}rad)`
      tickets.set(k, t)
      if (first && !rm) { t.hold = nowS() + Math.min(i, 7) * 0.11; t.ty = 0 }
      else if (!rm) moveTo(t, nx, Math.min(1.1, 0.5 + (t0.x - nx) / 2600), 0.05)
    }
    const el = t.el
    const moving = !rm && !fresh && t.tx !== nx
    const shownNo = moving ? t.no : i
    el.style.setProperty('--tw', tw + 'px')
    el.classList.toggle('empty', !hit)
    el.classList.toggle('lead1', i === 0 && !!hit)
    const prevNeed = new Set([...el.querySelectorAll('li.need span')].map((s) => s.textContent))
    const prevBuy = el.dataset.buy
    el.innerHTML = hit ? ticketHTML(hit, i, shownNo) : emptyTicketHTML(unmatched.length ? 'miss' : 'none')
    el.dataset.buy = hit ? hit.toBuy : ''
    if (!rm && !fresh && hit && prevBuy !== '' && prevBuy !== undefined && Number(prevBuy) !== hit.toBuy) {
      // the count changed: the figure rolls over and the ticket is re-pinned with a flick
      const b = el.querySelector('.buy b')
      if (b) b.classList.add(Number(prevBuy) > hit.toBuy ? 'down' : 'up')
      t.w += (Number(prevBuy) > hit.toBuy ? -1 : 1) * 1.1 * (tweaks.swing / 100)
      if (hit.toBuy === 0) {
        // the payoff: the stamp thunks down, the ticket kicks on its hook, the lamp flares
        el.querySelector('.stamp-ready')?.classList.add('hit')
        setTimeout(() => { t.w += 2.0 * (tweaks.swing / 100); t.calm = nowS() + 0.9; wake() }, 170)
        const pass = $('#top')
        pass.classList.remove('flare'); void pass.offsetWidth; pass.classList.add('flare')
        if (window.innerWidth < 860) setTimeout(() => el.querySelector('.buy')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }), 120)
      }
    }
    el.setAttribute('aria-label', hit ? `No ${no2(i)}: ${title(hit.r.name)}, ${hit.toBuy === 0 ? 'nothing' : hit.toBuy} to buy` : 'No recipes yet')
    el.setAttribute('role', hit ? 'group' : 'note')
    if (!rm && !fresh) for (const li of el.querySelectorAll('li.need')) {
      if (!prevNeed.has(li.querySelector('span').textContent)) { li.style.setProperty('--hl', 0); requestAnimationFrame(() => requestAnimationFrame(() => li.style.setProperty('--hl', 1))) }
    }
    t.h = el.offsetHeight
    if (i < 4) maxH = Math.max(maxH, t.h)
    if (rm) { t.x = t.tx = nx; t.m = null; t.y = t.ty = 0; t.th = t.w = 0; t.no = i; el.style.transform = `translate3d(${nx}px,0,0)` }
    else if (moving) {
      // A ticket moving up the ranks is lifted and carried over the others;
      // one moving down stays on the rail and slides behind it. Its number is
      // stamped when it lands.
      const T = 0.42 + Math.min(0.4, Math.abs(nx - t.x) / 3000)
      const up = nx < t.x
      moveTo(t, nx, T, up ? 0 : Math.min(i, 8) * 0.03)
      el.style.zIndex = up ? 3 : 1
      clearTimeout(t.land)
      if (up) t.ty = -22
      t.land = setTimeout(() => {
        t.ty = 0; el.style.zIndex = ''; t.no = i
        const n = el.querySelector('.no')
        if (n) { n.textContent = 'No ' + no2(i); n.classList.remove('stamp'); void n.offsetWidth; n.classList.add('stamp') }
        wake()
      }, T * 1000)
    } else if (!fresh) t.no = i
  })
  const track_w = slotX(want.length) + 40
  track.style.width = track_w + 'px'
  track.style.height = Math.max(maxH + 44, window.innerWidth < 520 ? 460 : 600) + 'px'
  // snap points, one per ticket, so a swipe lands on a ticket
  track.querySelectorAll('.snap').forEach((s) => s.remove())
  want.forEach((_, i) => { const s = document.createElement('i'); s.className = 'snap'; s.style.left = slotX(i) - PAD() + 'px'; track.appendChild(s) })
  $('#top').classList.toggle('ready', !!hits[0] && hits[0].toBuy === 0)
  $('#top').classList.toggle('none', !hits.length)
  if (!hits.length) wrap.scrollLeft = 0
  if (!rm) wake()
  requestAnimationFrame(railButtons)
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
    b.style.setProperty('--r', ((hash(item) - 0.5) * 8).toFixed(2) + 'deg'); b.style.setProperty('--j', ((hash(item + '·') - 0.5) * 10).toFixed(1) + 'px')
    b.dataset.item = item
    b.innerHTML = `<span>${esc(item)}</span><span class="x" aria-hidden="true">×</span>`
    b.setAttribute('aria-label', `${item}, in your kitchen. Take it down.`)
    if (idle.has(item.toLowerCase())) b.dataset.note = 'no recipe uses this yet'
    box.insertBefore(b, box.querySelector('.more-tape') || writer)
  }
  const used = pantry.length - idle.size
  const tapes = [...box.querySelectorAll('.tape')]
  const keep = 6
  const extra = tapes.length - keep
  tapes.forEach((t) => t.classList.remove('extra'))
  let more = box.querySelector('.more-tape')
  if (!more) { more = document.createElement('button'); more.type = 'button'; more.className = 'more-tape'; more.addEventListener('click', () => { $('#kitchen').classList.toggle('open'); renderLabels() }); box.insertBefore(more, writer) }
  $('#kitchen').classList.toggle('bare', !pantry.length)
  const fold = extra > 0
  if (fold && !$('#kitchen').classList.contains('open')) tapes.forEach((t, i) => { if (i >= keep - 1 && i < tapes.length - 1) t.classList.add('extra') })
  more.hidden = !fold
  more.textContent = $('#kitchen').classList.contains('open') ? 'Fewer' : `+${extra} more`
  $('#k-count').textContent = `${used} ${plural(used, 'label', 'labels')}${idle.size ? ` · ${idle.size} not in any recipe` : ''}`
  const st = $('#staples')
  const have = new Set(pantry.map((p) => p.toLowerCase()))
  const pool = isExample ? STAPLES : STAPLES.slice(2)
  st.innerHTML = pool.filter((s) => !have.has(s)).slice(0, 4).map((s) => `<button type="button" class="tape" data-add="${esc(s)}" style="--r:${((hash(s) - 0.5) * 4).toFixed(2)}deg" aria-label="Put up ${esc(s)}">+ ${esc(s)}</button>`).join('')
  $('#hint').classList.toggle('example', isExample && !unmatched.length)
  const h = hintText()
  if (typeof h === 'string') $('#hint').textContent = h; else $('#hint').innerHTML = h.html
}
function hintText() {
  if (!pantry.length) return 'Write what you have, one label at a time. Enter puts it up.'
  if (unmatched.length) {
    const w = unmatched[0]
    const c = closeWord(w.toLowerCase())
    if (c && pantry.some((p) => p.toLowerCase() === c)) return { html: `“${esc(w)}” matches nothing. Did you mean ${esc(c)}? It's already up. <button type="button" data-drop="${esc(w)}">Take “${esc(w)}” down</button>` }
    return c && c !== w.toLowerCase() ? { html: `No recipe uses “${esc(w)}”. Did you mean <button type="button" data-swap="${esc(w)}" data-to="${esc(c)}">${esc(c)}</button>?` } : `No recipe in this preview uses “${w}” yet.`
  }
  return isExample ? 'Example kitchen. Take a label down, write one, or tap □ on a ticket if you have it.' : (matchMedia('(pointer: fine)').matches && window.innerWidth > 860 ? 'Click a label to take it down. Tab finishes a word. Click a □ line on a ticket if you have it.' : 'Tap a label to take it down. Tap a □ line on a ticket if you have it.')
}

// The standings: the same rail, zoomed out. Every recipe is a stub on a hook,
// its ingredients printed as squares (filled: in your kitchen).
function stubHTML(h, i, small) {
  const pct = Math.round((h.have.length / h.r.lines.length) * 100)
  const cells = `<i class="meter"><i style="width:${pct}%"></i></i>`
  const tb = h.toBuy === 0 ? 'ready' : `${h.toBuy} to buy`
  return `<button type="button" class="stub${i === 0 ? ' lead1' : ''}${small ? ' small' : ' mini'}" data-open="${h.r.slug}" style="--sr:${((hash(h.r.slug) - 0.5) * 2.4).toFixed(2)}deg"><span class="clip"></span><span class="sp">
<span class="sno">No ${no2(i)}</span><span class="sname">${esc(title(h.r.name))}</span><span class="cells" aria-label="${h.have.length} of ${h.r.lines.length} ingredients in your kitchen">${cells}</span><span class="stb">${tb}</span></span></button>`
}
function renderTally() {
  const phone = window.innerWidth <= 520
  const showAll = $('#tally').dataset.all === '1'
  const per0 = phone ? 2 : window.innerWidth < 1000 ? 4 : 6
  const cap = phone ? 12 : per0 * 2
  const rows = !showAll ? hits.slice(0, cap) : hits
  if (!rows.length) { $('#tally').innerHTML = '<p class="now">Put up a label and the rail fills in here.</p>'; renderClose(); return }
  const per = phone ? 2 : window.innerWidth < 1000 ? 4 : 6
  let html = ''
  for (let i = 0; i < rows.length; i += per) html += `<div class="stub-rail" style="--per:${per};--n:${Math.min(per, rows.length - i)}"><div class="bar"></div>${rows.slice(i, i + per).map((h, j) => stubHTML(h, i + j)).join('')}</div>`
  if (hits.length > cap) html += `<button type="button" class="rail-more" data-all="${showAll ? 0 : 1}">${showAll ? `Show the top ${cap}` : `${hits.length - cap} more down the rail`}</button>`
  $('#tally').innerHTML = html
  if (typeof Camera !== 'undefined') Camera.watch()
  // pin each ordering rule to the stub where it actually decides the order
  const notes = []
  if (rows[1]) notes.push([0, rows[0].toBuy < rows[1].toBuy ? `fewest to buy goes first` : `fewest to buy goes first`])
  const tie = rows.findIndex((h, i) => i > 0 && rows[i + 1] && h.toBuy === rows[i + 1].toBuy && h.cover !== rows[i + 1].cover)
  if (tie > 0) notes.push([tie, `tied at ${rows[tie].toBuy}: more of yours wins`])
  const az = rows.findIndex((h, i) => rows[i + 1] && h.toBuy === rows[i + 1].toBuy && h.cover === rows[i + 1].cover)
  if (az >= 0 && az !== tie) notes.push([az, `still tied: A to Z`])
  const stubs = $('#tally').querySelectorAll('.stub')
  for (const [i, text] of notes) {
    const st = stubs[i]
    if (!st) continue
    const n = document.createElement('span')
    n.className = 'rule-note'
    n.setAttribute('aria-hidden', 'true')
    n.textContent = text
    st.appendChild(n)
    const nx = stubs[i + 1]
    const span = nx && nx.parentElement === st.parentElement ? nx.getBoundingClientRect().right - st.getBoundingClientRect().left - 8 : st.offsetWidth - 8
    n.style.setProperty('--rw', Math.max(60, span) + 'px')
    n.style.maxWidth = Math.max(160, span) + 'px'
    st.closest('.stub-rail').classList.add('noted')
  }
  renderClose()
}
// The close: your top three, still on the rail after service.
function renderClose() {
  const box = $('#close-tix')
  if (!box) return
  const order = [1, 0, 2].filter((i) => hits[i])
  box.innerHTML = order.map((i) => stubHTML(hits[i], i, true)).join('')
  // one lamp still on over your No. 01 after service
  const hang = box.parentElement
  let lamp = hang.querySelector('.close-lamp')
  if (!lamp) { const tr = document.createElement('div'); tr.className = 'ceiling-track set close-track'; hang.prepend(tr); lamp = document.createElement('div'); lamp.className = 'close-lamp'; lamp.innerHTML = lampSVG().replace(/id="(enamel|chrome|bulb)"/g, 'id="c-$1"').replace(/url\(#(enamel|chrome|bulb)\)/g, 'url(#c-$1)'); hang.prepend(lamp) }
  const first = box.querySelector('.stub.lead1')
  lamp.hidden = !first
  if (first) {
    const x = first.offsetLeft + first.offsetWidth / 2
    lamp.style.top = 138 - 194 * 0.8 - 14 + 'px'
    lamp.style.left = box.offsetLeft + x + 'px'
    hang.closest('.close').style.setProperty('--cl-x', x + hang.offsetLeft + 'px')
  }
}

function renderNow() {
  const h = hits[0]
  const n = pantry.length
  if (!n) { $('#now').textContent = 'Nothing in your kitchen yet, so the rail is empty.'; return }
  if (!h) { $('#now').textContent = `With ${n} ${plural(n, 'label', 'labels')} up, no recipe in this preview matches yet.`; return }
  const needs = h.need.map((l) => l.n)
  const list = needs.length === 0 ? 'nothing at all' : needs.length === 1 ? needs[0] : needs.length === 2 ? needs.join(' and ') : `${needs.length} things, starting with ${needs[0]}`
  $('#now').innerHTML = `With your ${n} ${plural(n, 'label', 'labels')}, ${hits.length} of the ${RECIPES.length} recipes make the rail${RECIPES.length - hits.length ? ` (the other ${RECIPES.length - hits.length} use nothing you've put up)` : ''}. <b>${esc(title(h.r.name))}</b> leads: it needs ${esc(list)}.`
}

function renderPanel() {
  const r = hits[0] ? hits[0].r : BY_SLUG['stir-fried-green-rice-eggs-and-ham-turkey-ham'] || RECIPES[0]
  if (hits[0]) $('#panel-front').innerHTML = ticketHTML(hits[0], 0, 0)
  $('#panel').innerHTML = `<div class="back">Back of ticket No 01</div><h3>${esc(title(r.name))}</h3><div class="fact" style="border:0;padding-top:0">Per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}</div>
<div class="fact big"><span>Calories</span><span>${Math.round(r.kcal)}</span><div class="note-row n1" aria-hidden="true">straight off the card</div></div>
<div class="fact"><span>Protein</span><b>${r.protein} g</b></div><div class="fact"><span>Carbohydrate</span><b>${r.carbs} g</b></div>
<div class="fact"><span>Fat</span><b>${r.fat} g</b></div><div class="fact"><span>Fiber</span><b>${r.fiber} g</b></div>
<div class="gaps"><div class="fact gap"><span>Sodium</span><span>not on the card</span></div><div class="fact gap"><span>Sugars</span><span>not on the card</span></div><div class="note-row n2" aria-hidden="true">nobody measured these, so no number</div></div>
<p class="src">Printed on the USDA Team Nutrition card for this recipe. Public domain.<span class="note-row n3" aria-hidden="true">every figure keeps its source and licence</span></p>`
}

// On wide screens the notes sit beside the label, each level with its row.
// They live outside the label, whose torn-edge mask would cut them off.
function placeSideNotes() {
  const wrapEl = $('.label-wrap'), label = $('#panel')
  if (!wrapEl || !label) return
  wrapEl.querySelectorAll('.side-note').forEach((n) => n.remove())
  if (window.innerWidth < 861) return
  const flip = $('#flip'), was = flip && flip.style.getPropertyValue('--turn'), lw = flip && flip.style.getPropertyValue('--lift')
  if (flip) { flip.style.setProperty('--turn', '180deg'); flip.style.setProperty('--lift', '0px') }
  const w = wrapEl.getBoundingClientRect()
  for (const [sel, text] of [['.fact.big', 'straight off the card'], ['.gaps', 'nobody measured these, so no number'], ['.src', 'every figure keeps its source and licence']]) {
    const row = label.querySelector(sel)
    if (!row) continue
    const r = row.getBoundingClientRect()
    const n = document.createElement('p')
    n.className = 'side-note'
    n.setAttribute('aria-hidden', 'true')
    n.textContent = text
    n.style.top = r.top - w.top + r.height / 2 + 'px'
    n.style.left = r.right - w.left + 28 + 'px'
    wrapEl.appendChild(n)
  }
  if (flip) { flip.style.setProperty('--turn', was); flip.style.setProperty('--lift', lw) }
}
function renderTallyReceipt() {
  const z = $('#zreport'); if (!z) return
  const ready = hits.filter((h) => h.toBuy === 0).length
  z.innerHTML = `<span>End of service</span><span>Labels up</span><b>${pantry.length}</b><span>Tickets on the rail</span><b>${hits.length}</b><span>Ready to cook</span><b>${ready}</b><span>Numbers invented</span><b>0</b>`
}
function renderPeek() {
  renderTallyReceipt()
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
  const off = RECIPES.length - hits.length
  const ready = hits.filter((h) => h.toBuy === 0).length
  $('#r-count').textContent = hits.length ? `${hits.length} of ${RECIPES.length} recipes${ready ? ` · ${ready} ready` : ''}` : 'none yet'
  $('#k-count').dataset.rail = hits.length ? ` · ${hits.length} on the rail` : ''
  renderLabels()
  renderRail(first)
  renderTally()
  renderNow()
  renderPanel()
  requestAnimationFrame(placeSideNotes)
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
  const d = e.target.closest('[data-drop]')
  if (d) { removeItem(d.dataset.drop, [...document.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === d.dataset.drop)); return }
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
  $('.rail-nav').hidden = max <= 2
}
wrap.addEventListener('scroll', () => { railButtons(); placeLamps(); if (!reduced()) wake() }, { passive: true })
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
  // tapping a "to buy" line says you have it after all: it goes up as a label
  const got = e.target.closest('[data-got]')
  if (got) { justGot.add(got.dataset.got); addItems(got.dataset.got); return }
  const el = e.target.closest('.ticket')
  if (el && BY_SLUG[el.dataset.slug]) openSheet(el.dataset.slug)
})
$('#tally').addEventListener('click', (e) => { const m = e.target.closest('.rail-more'); if (m) { $('#tally').dataset.all = m.dataset.all; renderTally(); return } const b = e.target.closest('[data-open]'); if (b) openSheet(b.dataset.open) })
$('#close-tix').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openSheet(b.dataset.open) })

// One heat lamp hangs over the closest ticket, as it would over a plate at
// the pass: enamel shade, chrome rim, a warm bulb, and a cone of light that
// falls on the wall behind ticket No. 01.
function lampSVG() {
  // enamel shade: dark body, a cool ceiling highlight, a warm rim where the
  // orange wall bounces back, a hot bulb with bloom under it
  return `<svg viewBox="0 0 150 230" aria-hidden="true"><defs>
<linearGradient id="enamel" x1="0" x2="1"><stop offset="0" stop-color="#55626b"/><stop offset=".16" stop-color="#25313a"/><stop offset=".5" stop-color="#091015"/><stop offset=".86" stop-color="#1c262e"/><stop offset="1" stop-color="#8a4a22"/></linearGradient>
<linearGradient id="enamelv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".0"/><stop offset=".8" stop-color="#000" stop-opacity=".0"/><stop offset="1" stop-color="#ff8a3d" stop-opacity=".35"/></linearGradient>
<linearGradient id="chrome" x1="0" x2="1"><stop offset="0" stop-color="#8b949b"/><stop offset=".3" stop-color="#f4f6f7"/><stop offset=".55" stop-color="#9aa3aa"/><stop offset=".8" stop-color="#e3e7ea"/><stop offset="1" stop-color="#6f787f"/></linearGradient>
<radialGradient id="bulb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff4e0"/><stop offset="1" stop-color="#ffc27f"/></radialGradient>
<radialGradient id="bloom" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3dc" stop-opacity=".95"/><stop offset=".3" stop-color="#ffd49a" stop-opacity=".45"/><stop offset="1" stop-color="#ffb066" stop-opacity="0"/></radialGradient></defs>
<line x1="75" y1="-900" x2="75" y2="98" stroke="#0b1217" stroke-width="2"/>
<rect x="68" y="92" width="14" height="10" rx="2" fill="url(#chrome)"/><rect x="63" y="100" width="24" height="12" rx="3" fill="url(#enamel)"/>
<path d="M58 110 h34 l41 80 q-58 13 -116 0z" fill="url(#enamel)"/>
<path d="M58 110 h34 l41 80 q-58 13 -116 0z" fill="url(#enamelv)"/>
<path d="M63 114 h7 l-33 69 q-7 -1 -12 -2z" fill="#fff" opacity=".2"/>
<path d="M66 116 h2 l-30 64 h-2z" fill="#fff" opacity=".55"/>
<path d="M92 110 l41 80" stroke="#ff9a52" stroke-width="2" opacity=".55" fill="none"/>
<ellipse cx="75" cy="191" rx="58.5" ry="9" fill="none" stroke="url(#chrome)" stroke-width="3"/>
<ellipse cx="75" cy="192" rx="55" ry="7.5" fill="#3a1d0a"/>
<ellipse class="bloom" cx="75" cy="200" rx="92" ry="38" fill="url(#bloom)"/>
<ellipse cx="75" cy="193" rx="44" ry="5.6" fill="url(#bulb)"/></svg>`
}
function hangSetLamps() {
  for (const wrapEl of document.querySelectorAll('.paper-wrap, .label-wrap, .tally-wrap')) {
    if (wrapEl.querySelector('.set-lamp')) continue
    const l = document.createElement('div')
    l.className = 'set-lamp'
    l.setAttribute('aria-hidden', 'true')
    l.innerHTML = lampSVG().replace(/id="(enamelv|enamel|chrome|bulb|bloom)"/g, 'id="s$1"').replace(/url\(#(enamelv|enamel|chrome|bulb|bloom)\)/g, 'url(#s$1)')
    const tr = document.createElement('div')
    tr.className = 'ceiling-track set'
    tr.setAttribute('aria-hidden', 'true')
    wrapEl.prepend(tr)
    wrapEl.prepend(l)
  }
}
function placeLamps() {
  const box = $('#lamps')
  if (!box.children.length) box.innerHTML = `<div class="cone"></div><div class="lamp">${lampSVG()}</div>`
  const pass = $('#top').getBoundingClientRect()
  const w = wrap.getBoundingClientRect()
  const tw = ticketW()
  const cx = w.left - pass.left + slotX(0) + tw / 2 - wrap.scrollLeft
  const railTop = w.top - pass.top
  const lamp = box.querySelector('.lamp')
  const lw = lamp.offsetWidth || 210
  const sc = lw / 150
  const narrow = window.innerWidth < 860
  const top = railTop - 194 * sc - (narrow ? 22 : 40)
  lamp.style.left = cx - lw / 2 + 'px'
  lamp.style.top = top + 'px'
  lamp.style.visibility = cx < -lw || cx > pass.width + lw ? 'hidden' : ''
  // the cord only shows below whatever sits above it (the header, or the
  // labels on a phone), so it never crosses text
  const nav = $('.nav').getBoundingClientRect(), mark = $('.mark').getBoundingClientRect()
  const absX = pass.left + cx
  const clear = false && !narrow && !(absX > nav.left - 24 && absX < nav.right + 24) && !(absX > mark.left - 24 && absX < mark.right + 24) && !(absX > $('#tw-btn').getBoundingClientRect().left - 24)
  let canopy = box.querySelector('.canopy')
  if (!canopy) { canopy = document.createElement('div'); canopy.className = 'canopy'; box.appendChild(canopy) }
  canopy.hidden = !clear
  canopy.style.left = cx - 22 + 'px'
  let track = box.querySelector('.ceiling-track')
  if (!track) { track = document.createElement('div'); track.className = 'ceiling-track'; box.appendChild(track) }
  const above = narrow ? $('#kitchen').getBoundingClientRect().bottom : clear ? pass.top : $('.top').getBoundingClientRect().bottom
  const trackY = above - pass.top + 14
  track.hidden = clear
  track.style.top = trackY + 'px'
  const tw2 = Math.min(240, pass.width * 0.5)
  track.style.left = cx - tw2 / 2 + 'px'
  track.style.width = tw2 + 'px'
  const from = clear ? 0 : Math.max(0, trackY - top + 4)
  lamp.style.webkitMaskImage = lamp.style.maskImage = from ? `linear-gradient(transparent ${from}px, #000 ${from + 1}px)` : 'none'
  const cone = box.querySelector('.cone')
  const bulbY = top + 193 * sc
  cone.style.left = cx + 'px'
  cone.style.top = bulbY + 'px'
  cone.style.width = tw + 140 + 'px'
  cone.style.height = Math.max(320, (tickets.get(hits[0]?.r.slug)?.h || 500) + 80) + 'px'
  $('#top').style.setProperty('--lamp-x', cx + 'px')
  $('#top').style.setProperty('--lamp-y', bulbY + 'px')
}
// phone bar: the top ticket, while the rail is off screen and the kitchen isn't
let railSeen = true, kitchenSeen = true
new IntersectionObserver((es) => { for (const e of es) { if (e.target.id === 'rail-wrap') railSeen = e.isIntersecting; else kitchenSeen = e.isIntersecting } }, { threshold: 0.05 }).observe(wrap)
addEventListener('scroll', () => { $('#peek').classList.toggle('on', window.innerWidth <= 860 && !railSeen && $('#top').getBoundingClientRect().bottom < 40) }, { passive: true })

$('#peek').addEventListener('click', () => { wrap.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }) })

// ---------- recipe sheet ----------
let lastFocus = null
// Amounts and method as the card prints them. The card's PDF lost some
// fractions to stray letters ("V tsp"); those show as "?" with a note, never a guess.
const GLYPH = /(^|\s)([A-Z])(?=\s(?:tsp|Tbsp|cups?|oz|lb|inch|in\.?)\b)/g
const unclear = (t) => GLYPH.test(t)
const mendAmount = (t) => esc(t).replace(GLYPH, '$1<abbr title="amount unclear on the card">?</abbr>')
function openSheet(slug) {
  const r = BY_SLUG[slug]
  if (!r) return
  const hit = hits.find((h) => h.r.slug === slug)
  const haveSet = new Set(hit ? hit.have.map((l) => l.n) : [])
  const need = hit ? hit.need : r.lines
  const buyText = need.map((l) => l.n).join('\n')
  let lost = false
  const lines = r.lines.map((l) => {
    const has = haveSet.has(l.n)
    GLYPH.lastIndex = 0
    if (l.q && unclear(l.q)) lost = true
    GLYPH.lastIndex = 0
    return `<li class="${has ? 'have' : 'need'}"><i>${has ? '✓' : '□'}</i><span class="q">${l.q ? mendAmount(l.q) : ''}</span><span>${has ? esc(l.n) : `<mark>${esc(l.n)}</mark>`}</span></li>`
  }).join('')
  const steps = r.steps.map((st) => { GLYPH.lastIndex = 0; if (unclear(st)) lost = true; GLYPH.lastIndex = 0; return `<li>${mendAmount(st)}</li>` }).join('')
  $('#sh-body').innerHTML = `<div class="sh-meta"><span>${hit ? `No ${no2(hits.indexOf(hit))} · off the rail` : 'Not on your rail yet'}</span><span class="sv">Serves ${r.serves}</span></div>
<h2 id="sh-title">${esc(title(r.name))}</h2>
<div class="sh-buy">${need.length ? `<b>${need.length}</b> <span>To buy: ${esc(need.map((l) => l.n).join(', '))}</span>` : '<b>0</b> <span>To buy. You have everything on the card.</span>'}</div>
${need.length ? '<button type="button" class="copy" id="copy">Copy the shopping list</button>' : ''}
<div class="facts top">${'<div><b>' + Math.round(r.kcal) + '</b><span>kcal</span></div><div><b>' + r.protein + '<small>g</small></b><span>protein</span></div><div><b>' + r.carbs + '<small>g</small></b><span>carbs</span></div><div><b>' + r.fat + '<small>g</small></b><span>fat</span></div><div><b>' + r.fiber + '<small>g</small></b><span>fiber</span></div>'}</div>
<h3>Ingredients</h3><ul class="ing">${lines}</ul>
<h3>Method</h3><ol class="steps">${steps}</ol>
<h3>Nutrition per serving${sizeOf(r) ? ` (${esc(sizeOf(r))})` : ''}</h3>
<div class="facts"><div><b>${Math.round(r.kcal)}</b><span>kcal</span></div><div><b>${r.protein}<small>g</small></b><span>protein</span></div><div><b>${r.carbs}<small>g</small></b><span>carbs</span></div><div><b>${r.fat}<small>g</small></b><span>fat</span></div><div><b>${r.fiber}<small>g</small></b><span>fiber</span></div></div>
<p class="src">${lost ? '“?” marks an amount the source PDF lost; check it on the original card. ' : ''}Recipe and nutrition panel: ${esc(DATA.meta.attribution)} <a href="${esc(r.url)}" rel="noopener">The original card ↗</a></p>`
  const copy = $('#copy')
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(buyText); copy.textContent = 'Copied' } catch { copy.textContent = 'Copying is blocked here' }
  })
  lastFocus = document.activeElement
  $('#sheet').inert = false
  $('#sheet').classList.add('on')
  $('#scrim').classList.add('on')
  $('#sheet').scrollTop = 0
  setTimeout(() => $('#sheet').focus({ preventScroll: true }), 30)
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
  $('#vers').innerHTML = VERSION.list.map((v) => `<a href="${v.id === latest ? 'index.html' : v.href}"${v.id === VERSION.current ? ' aria-current="page"' : ''}><b>${v.id}</b><small>${esc(v.note)}</small></a>`).join('') +
    '<a class="dirs" href="directions.html"><b>A·B·C</b><small>Sketches</small></a>'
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
  if (typeof Wall !== 'undefined') { const until = performance.now() + 700; const loop = () => { Wall.draw(); if (performance.now() < until) requestAnimationFrame(loop) }; requestAnimationFrame(loop) }
  if (on) setTimeout(() => tw.focus({ preventScroll: true }), 30)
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

<!--WALL-->
// ---------- the camera pulls back ----------
// Leaving the hero, the rail eases back (scale and lift), as if the camera
// were pulling away from the pass; then the whole rail's stubs drop onto
// their hooks in sequence and swing to rest. Resting state is always the
// visible one, so nothing waits on scroll to be readable.
const Camera = (() => {
  const right = $('.right'), pass = $('#top')
  let q = false
  function frame() {
    q = false
    if (reduced() || window.innerWidth < 861) { right.style.transform = ''; return }
    const r = pass.getBoundingClientRect()
    const k = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height * 0.85)))
    const e = k * k * (3 - 2 * k)
    right.style.transformOrigin = '30% 0'
    right.style.transform = e ? `translate3d(0,${(-e * 40).toFixed(1)}px,0) scale(${(1 - e * 0.16).toFixed(4)})` : ''
    if (typeof Wall !== 'undefined') Wall.draw()
  }
  function scenes() {
    const H = window.innerHeight
    const flip = $('#flip')
    if (flip) {
      const r = flip.getBoundingClientRect()
      const p = reduced() ? 1 : Math.min(1, Math.max(0, (H * 0.92 - r.top) / (H * 0.5)))
      const e = p * p * (3 - 2 * p)
      flip.style.setProperty('--turn', (e * 180).toFixed(2) + 'deg')
      flip.style.setProperty('--lift', '0px')
      flip.parentElement.classList.toggle('turned', e > 0.92)
    }
    // the service clock: 18:00 at the top of the page, each section's tag on time, 23:58 at the close
    const marks = [[0, 18 * 60]]
    document.querySelectorAll('main .clock').forEach((c) => { const m = c.textContent.match(/(\d\d):(\d\d)/); if (m) marks.push([c.getBoundingClientRect().top + scrollY, +m[1] * 60 + +m[2]]) })
    const end = $('.closed-big'); if (end) marks.push([end.getBoundingClientRect().top + scrollY, 23 * 60 + 58])
    marks.sort((a, b) => a[0] - b[0])
    const y = scrollY + 140
    let t = marks[0][1]
    for (let i = 0; i < marks.length - 1; i++) { const [y0, t0] = marks[i], [y1, t1] = marks[i + 1]; if (y >= y0) t = y >= y1 ? t1 : t0 + (t1 - t0) * (y - y0) / Math.max(1, y1 - y0) }
    t = Math.max(t, 18 * 60)
    const hh = Math.floor(t / 60), mm = Math.floor(t % 60)
    const sc = $('#svc-clock span'); const txt = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
    if (sc.textContent !== txt) sc.textContent = txt
    const ck = $('#svc-clock')
    if (ck.parentElement !== $('#peek')) { const cr = ck.getBoundingClientRect(); let hitP = false; for (const [x, yy] of [[cr.left + 4, cr.top + cr.height / 2], [cr.right - 4, cr.top + cr.height / 2], [cr.left + cr.width / 2, cr.bottom + 6]]) { const u = document.elementFromPoint(x, yy); if (u && u.closest('.stub, .paper, .label, .flip, .ticket, .close-tix, h2, .sec-head p, .now, .legend, .docket p, .close-form')) hitP = true } ck.classList.toggle('dodge', hitP) }
    $('#svc-clock').classList.toggle('late', t >= 21 * 60)
    $('#svc-clock').classList.toggle('away', $('#top').getBoundingClientRect().bottom > H * 0.5 || (!!end && end.getBoundingClientRect().top < H * 0.95))
    $('#svc-clock').classList.toggle('shut', t >= 23 * 60 + 58)
  }
  // on a phone the clock rides in the sticky ticket bar instead of over the copy
  function dock() { const c = $('#svc-clock'), pk = $('#peek'); if (window.innerWidth <= 860) { if (c.parentElement !== pk) pk.insertBefore(c, $('#peek-go')) } else if (c.parentElement === pk) document.body.appendChild(c) }
  dock(); addEventListener('resize', dock)
  addEventListener('scroll', () => requestAnimationFrame(scenes), { passive: true })
  addEventListener('resize', () => requestAnimationFrame(scenes))
  requestAnimationFrame(scenes)
  addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(frame) } }, { passive: true })
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting || reduced()) continue
      io.unobserve(e.target)
      e.target.querySelectorAll('.stub').forEach((st, i) => {
        st.style.setProperty('--d', Math.min(i * 28, 520) + 'ms')
        st.classList.remove('drop'); void st.offsetWidth; st.classList.add('drop')
      })
      if (typeof Wall !== 'undefined') { const until = performance.now() + 2600; const loop = () => { Wall.draw(); if (performance.now() < until) requestAnimationFrame(loop) }; requestAnimationFrame(loop) }
    }
  }, { threshold: 0.25 })
  function watch() { document.querySelectorAll('.stub-rail').forEach((r) => io.observe(r)) }
  return { watch }
})()

// ---------- boot ----------
function start(saved) {
  if (saved && Array.isArray(saved.pantry)) { pantry = saved.pantry; isExample = !!saved.isExample }
  applyTweaks()
  buildTweaks()
  $('#n-recipes').textContent = RECIPES.length
  $('#n-recipes-2').textContent = RECIPES.length
  update(true)
  hangSetLamps()
  Wall.draw()
  setTimeout(Wall.draw, 400)
  const lightUp = () => $('#top').classList.add('lit')
  if (reduced()) lightUp(); else setTimeout(lightUp, 380 + Math.min(hits.length, 7) * 110)
  routeHash()
  let rw = window.innerWidth
  window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - rw) > 2) { rw = window.innerWidth; renderRail(false); renderTally() } placeLamps(); placeSideNotes() })
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { renderRail(false); placeLamps(); placeSideNotes() })
  window.claude?.hot?.snapshot?.(() => ({ pantry, isExample }))
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {})
