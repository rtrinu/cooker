import { DEMO, ctaText, decidingRule, finderHref, pickDemo, tieRules } from './rules.ts'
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

  // ---------- helpers ----------
  const $ = (s, el = ROOT) => el.querySelector(s)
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

  const RECIPES = api.recipes
  const TOTAL = api.total
  // the recipe list fills in after the hero; look recipes up as they arrive
  const BY_SLUG = new Proxy({}, { get: (_, slug) => RECIPES.find((r) => r.slug === slug) })
  const EXAMPLE = ['olive oil', 'garlic', 'onion', 'paprika', 'cumin', 'spinach', 'chickpeas', 'tomatoes', 'chicken stock', 'salt', 'black pepper']
  const STAPLES = ['golden raisins', 'red wine vinegar', 'eggs', 'rice', 'chicken', 'black beans', 'pasta', 'carrots', 'sweet potatoes', 'cheese', 'lentils', 'quinoa', 'corn', 'lime', 'tortillas', 'celery']

  // Words the label writer can complete to: every ingredient on every card,
  // most-used first, plus the staples.
  const VOCAB = api.vocab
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
  const tweaks = { ...TWEAK_DEFAULTS }

  function applyTweaks() {
    const root = ROOT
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
  }

  // ---------- state ----------
  let pantry = store.get('cooker-kitchen', null) || [...EXAMPLE]
  let isExample = !store.get('cooker-kitchen', null)
  let hits = []
  // How many recipes the finder matched; the rail shows the first of them.
  let onRail = 0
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
    return `<div class="clip"></div><div class="tp"><div class="row"><span class="no">No ${no2(no)}</span><span>${r.serves ? 'Serves ' + r.serves : ''}</span></div><div class="rule"></div>
  <h3>${esc(title(r.name))}</h3>${buy}<ul>${lines.join('')}${more}</ul>
  <div class="foot"><div class="rule"></div><div class="row"><span>${r.kcal != null ? (r.partial ? '≥ ' : '') + Math.round(r.kcal) + (r.serves ? ' kcal a serving' : ' kcal, whole recipe') : 'kcal not measured'}</span><span>${sizeOf(r) ? esc(sizeOf(r)) : 'size not given'}</span></div><button type="button" class="link open${hit.toBuy === 0 ? ' go' : ''}" data-open="${r.slug}">${hit.toBuy === 0 ? 'Cook it: open the recipe' : 'Open the recipe'} <span aria-hidden="true">→</span></button></div></div>`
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
    // snap points, one per ticket, so a swipe lands a ticket in the first slot,
    // under the lamp (the rail's scroll-padding is PAD, so each snap sits at the
    // ticket's own left edge)
    track.querySelectorAll('.snap').forEach((s) => s.remove())
    want.forEach((_, i) => { const s = document.createElement('i'); s.className = 'snap'; s.style.left = slotX(i) + 'px'; track.appendChild(s) })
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
      return c && c !== w.toLowerCase() ? { html: `No recipe uses “${esc(w)}”. Did you mean <button type="button" data-swap="${esc(w)}" data-to="${esc(c)}">${esc(c)}</button>?` } : `No recipe in Cooker uses “${w}” yet.`
    }
    return isExample ? 'Example kitchen. Take a label down, write one, or tap □ on a ticket if you have it.' : (matchMedia('(pointer: fine)').matches && window.innerWidth > 860 ? 'Click a label to take it down. Tab finishes a word. Click a □ line on a ticket if you have it.' : 'Tap a label to take it down. Tap a □ line on a ticket if you have it.')
  }

  // The standings: the same rail, zoomed out. Every recipe is a stub on a hook,
  // its ingredients printed as squares (filled: in your kitchen).
  function stubHTML(h, i, small) {
    const got = Math.max(0, h.total - h.toBuy)
    const pct = Math.round((got / Math.max(1, h.total)) * 100)
    const cells = `<i class="meter"><i style="width:${pct}%"></i></i>`
    const tb = h.toBuy === 0 ? 'ready' : `${h.toBuy} to buy`
    return `<button type="button" class="stub${i === 0 ? ' lead1' : ''}${small ? ' small' : ' mini'}" data-open="${h.r.slug}" style="--sr:${((hash(h.r.slug) - 0.5) * 2.4).toFixed(2)}deg"><span class="clip"></span><span class="sp">
  <span class="sno">No ${no2(i)}</span><span class="sname">${esc(title(h.r.name))}</span><span class="cells" aria-label="${got} of ${h.total} ingredients in your kitchen">${cells}</span><span class="stb">${tb}</span></span></button>`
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

  function renderPanel() {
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
    for (const [sel, text] of [['.fact.big', hits[0] && hits[0].r.kcal == null ? 'no number until someone measures it' : 'added up from its ingredients'], ['.gaps', 'nobody measured these, so no number']]) {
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
    const list = hits[0] ? hits[0].need.length : 0
    z.innerHTML = `<span>End of service</span><span>Labels up</span><b>${pantry.length}</b><span>Tickets on the rail</span><b>${onRail}</b><span>Ready to cook</span><b>${ready}</b><span>Shopping list</span><b>${list} ${plural(list, 'item', 'items')}</b><span>Accounts made</span><b>0</b><span>Numbers invented</span><b>0</b>`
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
      $('#live').textContent = h ? `Closest: ${title(h.r.name)}, ${h.toBuy === 0 ? 'nothing' : h.toBuy} to buy. ${onRail} recipes on the rail.` : 'No recipes on the rail.'
    }, 400)
  }

  let rankSeq = 0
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
    const off = TOTAL - hits.length
    const ready = hits.filter((h) => h.toBuy === 0).length
    $('#r-count').textContent = hits.length ? `${onRail} of ${TOTAL} recipes${ready ? ` · ${ready} ready` : ''}` : 'none yet'
    $('#k-count').dataset.rail = hits.length ? ` · ${onRail} on the rail` : ''
    renderLabels()
    renderRail(first)
    renderClose()
    renderPanel()
    requestAnimationFrame(placeSideNotes)
    renderPeek()
    renderCtas()
    placeLamps()
    if (!first) announce()
  }

  // ---------- the docket's figures ----------
  // The kitchen's recipe and ingredient counts from the API, counted up once
  // when the docket comes into view (the standalone page has no API).
  const STATS = typeof api !== 'undefined' ? api.stats : null
  if (STATS && $('.figs')) new IntersectionObserver((es, io) => {
    for (const e of es) {
      if (!e.isIntersecting) continue
      io.disconnect()
      for (const el of $('.figs').querySelectorAll('[data-count]')) {
        const to = STATS[el.dataset.count]
        if (reduced()) { el.textContent = to; continue }
        const t0 = performance.now()
        const step = (now) => { const t = Math.min(1, (now - t0) / 2000); el.textContent = Math.round((1 - (1 - t) ** 3) * to); if (t < 1) requestAnimationFrame(step) }
        requestAnimationFrame(step)
      }
    }
  }, { threshold: 0.5 }).observe($('.figs'))

  // ---------- calls to action ----------
  // One way into the Finder, with your labels and the tab you chose. The
  // rules come from rules.ts in the app; the standalone page has no Finder.
  let demoMode = 'any'
  function renderCtas() {
    if (typeof finderHref !== 'function') return
    const href = finderHref(pantry, demoMode)
    for (const id of ['#cta-hero', '#cta-close']) { const a = $(id); if (a) { a.setAttribute('href', href); a.textContent = ctaText(onRail) } }
    const nav = $('#nav-cta'); if (nav) nav.setAttribute('href', href)
  }
  // the nav button stays quiet while the hero's button is on screen
  if ($('#cta-hero') && $('#nav-cta')) new IntersectionObserver((es) => { for (const e of es) $('#nav-cta').classList.toggle('quiet', e.isIntersecting) }, { threshold: 0 }).observe($('#cta-hero'))

  // ---------- the kitchen labels ----------
  function addItems(text) {
    const items = text.split(',').map((s) => s.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean)
    if (!items.length) return false
    if (isExample) isExample = false
    const added = []
    for (const it of items) if (!pantry.some((p) => p.toLowerCase() === it)) { pantry.push(it); added.push(it) }
    update()
    if (!reduced()) for (const it of added) { const el = [...ROOT.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === it); if (el) el.classList.add('sticking') }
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
      removeItem(lastItem, [...ROOT.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === lastItem))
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
    if (d) { removeItem(d.dataset.drop, [...ROOT.querySelectorAll('#labels .tape')].find((t) => t.dataset.item === d.dataset.drop)); return }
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
  let drag = null, dragged = false, coasting = 0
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
  onWin('pointermove', (e) => {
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
  onWin('pointerup', () => {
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
  $('#track').addEventListener('click', (e) => {
    if (dragged) { dragged = false; return }
    // tapping a "to buy" line says you have it after all: it goes up as a label
    const got = e.target.closest('[data-got]')
    if (got) { justGot.add(got.dataset.got); addItems(got.dataset.got); return }
    const el = e.target.closest('.ticket')
    if (el && BY_SLUG[el.dataset.slug]) openSheet(el.dataset.slug)
  })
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
    for (const wrapEl of ROOT.querySelectorAll('.paper-wrap, .label-wrap, .tally-wrap')) {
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
    // the lamp hangs over the rail's first slot, not over No 01: scroll the
    // rail and the tickets pass under it, and the lamp stays on screen
    const cx = w.left - pass.left + slotX(0) + tw / 2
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
    const clear = false && !narrow && !(absX > nav.left - 24 && absX < nav.right + 24) && !(absX > mark.left - 24 && absX < mark.right + 24)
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
  onWin('scroll', () => { $('#peek').classList.toggle('on', window.innerWidth <= 860 && !railSeen && $('#top').getBoundingClientRect().bottom < 40) }, { passive: true })

  $('#peek').addEventListener('click', () => { wrap.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }) })

  // ---------- recipe sheet ----------
  let lastFocus = null
  // Amounts and method as the card prints them. The card's PDF lost some
  // fractions to stray letters ("V tsp"); those show as "?" with a note, never a guess.
  const GLYPH = /(^|\s)([A-Z])(?=\s(?:tsp|Tbsp|cups?|oz|lb|inch|in\.?)\b)/g
  const unclear = (t) => GLYPH.test(t)
  const mendAmount = (t) => esc(t).replace(GLYPH, '$1<abbr title="amount unclear on the card">?</abbr>')
  // A partial panel is a lower bound, so its figures read "at least".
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
  <h3>Ingredients</h3><ul class="ing">${lines}</ul>${d.incomplete ? `<p class="sh-warn">${esc(d.incomplete)}</p>` : ''}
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
  function closeSheet() {
    $('#sheet').classList.remove('on')
    $('#scrim').classList.remove('on')
    $('#sheet').inert = true
    try { history.replaceState(history.state, '', location.pathname + location.search) } catch {}
    if (lastFocus) lastFocus.focus({ preventScroll: true })
  }
  $('#sh-close').addEventListener('click', closeSheet)
  $('#scrim').addEventListener('click', closeSheet)
  onDoc('keydown', (e) => {
    if (e.key === 'Escape') { if ($('#sheet').classList.contains('on')) closeSheet(); }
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
  onWin('hashchange', routeHash)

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

  // ---------- the wall: glazed tile lit by the lamps (WebGL) ----------
  // One fixed canvas behind the page. Tiles live in page space (they scroll
  // with the page); each lamp is a light whose pool falls on the tiles, with a
  // glaze highlight on the bevels; every paper object in view casts a soft
  // shadow away from its nearest lamp, so tickets throw moving shadows as they
  // swing. Night is the wall's own lights going off tile by tile from the top
  // of the nutrition section down, leaving only the lamps.
  const Wall = (() => {
    const cv = document.createElement('canvas')
    cv.id = 'wall'
    cv.setAttribute('aria-hidden', 'true')
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' })
    if (!gl) { ROOT.classList.add('nogl'); return { draw() {}, on: false } }
    const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
    const FS = `precision highp float;
  uniform vec2 uRes;uniform float uDpr,uScroll,uNightA,uNightB,uGrain,uDark;uniform vec3 uWall,uLC;
  uniform vec4 uL[6];uniform int uNL;uniform float uKnee,uDusk;uniform vec4 uT[8];uniform int uNT;uniform vec4 uB[14];uniform float uA[14];uniform int uNB;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float sdBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
  void main(){
    vec2 fr=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
    vec2 pg=fr+vec2(0.,uScroll);
    float T=144.;vec2 c=floor(pg/T);vec2 f=pg-c*T;
    float tone=h(c)-.5;
    float ed=min(min(f.x,T-f.x),min(f.y,T-f.y));
    float grout=1.-smoothstep(1.4,3.2,ed);
    // glazed face: a pillowed tile (glaze pools thicker at the centre), rounded bevel
    // crazing: a fine crackle in the glaze (cell edges of a jittered grid)
    vec2 cp=pg/23.;vec2 ci=floor(cp);float d1=9.,d2=9.;
    for(int yy=-1;yy<=1;yy++)for(int xx=-1;xx<=1;xx++){vec2 g=vec2(float(xx),float(yy));vec2 o=vec2(h(ci+g),h(ci+g+3.7));float dd=length(g+o-fract(cp));if(dd<d1){d2=d1;d1=dd;}else if(dd<d2)d2=dd;}
    float crack=(1.-smoothstep(.0,.045,d2-d1))*smoothstep(10.,16.,ed);
    vec3 n=vec3(0.,0.,1.);
    float bw=9.;
    n.x+=-pow(1.-clamp(f.x/bw,0.,1.),2.)*.9+pow(1.-clamp((T-f.x)/bw,0.,1.),2.)*.9;
    n.y+=-pow(1.-clamp(f.y/bw,0.,1.),2.)*.9+pow(1.-clamp((T-f.y)/bw,0.,1.),2.)*.9;
    n=normalize(n);
    float nf=clamp((pg.y-uNightA)/max(1.,uNightB-uNightA),0.,1.);
    float prox=0.;
    for(int i=0;i<6;i++){ if(i>=uNL)break; vec2 dl=uL[i].xy-fr; prox=max(prox,exp(-dot(dl,dl)/(uL[i].w*uL[i].w*.9))); }
    float nk=smoothstep(0.,uKnee,nf)*.68+nf*.32;
    float night=max(clamp(nk-prox*.3,0.,1.),uDark);
    // text sits on paper-smooth glaze: grout and glints fade under copy
    float calm=0.;
    for(int k=0;k<8;k++){ if(k>=uNT)break; vec4 R=uT[k]; vec2 dq=abs(fr-R.xy)-R.zw; calm=max(calm,1.-smoothstep(0.,26.,max(dq.x,dq.y))); }
    float amb=mix(mix(.5,.24,uDusk),.2,night);
    vec3 base=uWall*(1.+tone*.08);
    vec3 col=base*amb*(.9+.1*n.z);
    // the glaze mirrors the ceiling: a soft bright band near each tile's top
    float refl0=smoothstep(.0,.25,f.y/T)*(1.-smoothstep(.25,.6,f.y/T));
    float refl=refl0;col+=vec3(1.,.93,.85)*refl*mix(.05,.035,night)*n.z;
    float glow=0.;
    for(int i=0;i<6;i++){ if(i>=uNL)break;
      vec4 L=uL[i];vec2 d=L.xy-fr;float r=L.w;vec2 dc=vec2(d.x*mix(1.,1.7,uDusk),d.y*(d.y>0.?1.5:1.));float dd=dot(dc,dc);
      float a=L.z*(.6*exp(-dd/(r*r))+.4/(1.+dd/(r*r)*3.));glow+=a;
      vec3 ld=normalize(vec3(d,150.));
      float df=max(dot(n,ld),0.);
      vec3 hv=normalize(ld+vec3(0.,0.,1.));
      float nh=max(dot(n,hv),0.);
      float sp=(pow(nh,320.)*2.2+pow(nh,40.)*.14)*L.z*exp(-dd/(r*r*1.4));
      col+=uLC*a*df*mix(mix(.95,1.25,uDusk),1.2,night)*(base*1.25+mix(.08,.15,night))+vec3(1.,.95,.86)*sp*(1.-calm*.85);
    }
    float sh=0.;
    for(int j=0;j<14;j++){ if(j>=uNB)break;
      vec4 B=uB[j];vec2 lp=vec2(B.x,B.y-600.);float best=1e9;
      for(int i=0;i<6;i++){ if(i>=uNL)break; vec2 dd=B.xy-uL[i].xy; float q2=dot(dd,dd); if(q2<best){best=q2;lp=uL[i].xy;} }
      vec2 dir=B.xy-lp;float dl=length(dir);dir=dl>1.?dir/dl:vec2(0.,1.);
      vec2 o=dir*clamp(dl*.05,8.,26.)+vec2(0.,10.);
      vec2 p=fr-B.xy-o;float ca=cos(-uA[j]),sa=sin(-uA[j]);p=vec2(ca*p.x-sa*p.y,sa*p.x+ca*p.y);
      float s=sdBox(p,B.zw-4.);
      sh=max(sh,1.-smoothstep(-10.,22.,s));
    }
    col*=1.-sh*mix(.34,.5,night);
    col*=1.-grout*mix(.16,.32,night)*(1.-calm*.8);
    col*=1.-crack*.07*(1.-calm);
    col+=crack*.05*(1.-calm)*clamp(glow*1.4,0.,1.);
    vec2 gp=floor(fr*uDpr);
    col+=(h(gp*.37+vec2(13.1,7.7))-.5)*uGrain*.018;
    gl_FragColor=vec4(col,1.);
  }`
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : (console.warn(gl.getShaderInfoLog(o)), null) }
    const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS)
    if (!vs || !fs) { ROOT.classList.add('nogl'); return { draw() {}, on: false } }
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { draw() {}, on: false }
    gl.useProgram(pr)
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n) => gl.getUniformLocation(pr, n)
    const u = { dusk: U('uDusk'), knee: U('uKnee'), T: U('uT'), nt: U('uNT'), res: U('uRes'), dpr: U('uDpr'), scroll: U('uScroll'), na: U('uNightA'), nb: U('uNightB'), grain: U('uGrain'), dark: U('uDark'), wall: U('uWall'), lc: U('uLC'), L: U('uL'), nl: U('uNL'), B: U('uB'), A: U('uA'), nb2: U('uNB') }
    ROOT.prepend(cv)
    let first = true
    let W = 0, H = 0, dpr = 1
    function size() {
      dpr = Math.min(1.5, window.devicePixelRatio || 1)
      W = window.innerWidth; H = window.innerHeight
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      gl.viewport(0, 0, cv.width, cv.height)
    }
    size()
    const probe = document.createElement('i')
    probe.style.cssText = 'position:absolute;width:0;height:0;background:var(--wall);pointer-events:none'
    ROOT.appendChild(probe)
    const rgb = (s) => { const m = s.match(/[\d.]+/g); return m ? m.slice(0, 3).map((v) => Number(v) / 255) : [1, .48, .12] }
    const seen = (r) => r.bottom > -200 && r.top < H + 200 && r.width > 0
    let queued = false
    // each lamp belongs to a scene; once the scene has scrolled away its lamp
    // flickers off (and back on if you return)
    const state = new Map()
    const FL = [1, .15, .9, .05, .6, .3, 0]
    function power(el, wantOn) {
      let s = state.get(el)
      const now = performance.now()
      if (!s) { s = { on: wantOn, t: -1e9 }; state.set(el, s) }
      if (s.on !== wantOn) { s.on = wantOn; s.t = now; el.classList.toggle('lamp-off', !wantOn); el.classList.remove('flick'); void el.offsetWidth; el.classList.add('flick'); const until = now + 760; const loop = () => { draw(); if (performance.now() < until) requestAnimationFrame(loop) }; requestAnimationFrame(loop) }
      const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? FL.length - 1 : Math.min(FL.length - 1, Math.floor((now - s.t) / 100))
      const v = FL[k]
      return s.on ? 1 - v : v
    }
    const scene = (el) => el.closest('.paper-wrap, .label-wrap, .tally-wrap, .close-hang, .pass')
    function wanted(el) {
          const sc = scene(el); if (!sc) return true
      if (sc.classList.contains('close-hang')) { const end = ROOT.querySelector('.closed-big'); return !end || end.getBoundingClientRect().top > H * 0.62 }
      return sc.getBoundingClientRect().bottom > H * 0.28
    }
    function frame() {
      queued = false
      if (window.innerWidth !== W || window.innerHeight !== H) size()
      const wall = rgb(getComputedStyle(probe).backgroundColor)
      // lights: the bulb, pushed down so the pool falls on the wall below it
      const Ls = []
      const lamp = $('#lamps .lamp'), pass = $('#top')
      const lampOn = lamp && pass.classList.contains('lit')
      const push = (el, k, rad) => { if (!el || Ls.length >= 6 || el.hidden) return; const r = el.getBoundingClientRect(); const pw = power(el, wanted(el)); if (!(r.bottom > -rad && r.top < H + 200 && r.width > 0)) return; if (pw <= 0.001) return; Ls.push([r.left + r.width / 2, r.bottom + rad * 0.32, k * pw * (tweaks.lamp / 100), rad]) }
      if (lampOn) push(lamp, pass.classList.contains('ready') ? 1.7 : 1.22, Math.min(pass.classList.contains('ready') ? 820 : 700, W * (pass.classList.contains('ready') ? 0.62 : 0.54)))
      ROOT.querySelectorAll('.set-lamp').forEach((l) => push(l, 0.7, 380))
      push($('.close-lamp'), 0.85, 420)
      // the lamps warm the paper they hang under
      const litOf = (r) => { let v = 0; for (const L of Ls) { const dx = L[0] - (r.left + r.width / 2), dy = L[1] - r.top; v = Math.max(v, L[2] * Math.exp(-(dx * dx + dy * dy) / (L[3] * L[3] * 1.1))) } return Math.min(1.2, v).toFixed(3) }
      for (const t of tickets.values()) t.el.style.setProperty('--lit', litOf(t.el.getBoundingClientRect()))
      ROOT.querySelectorAll('.paper, #panel, .flip .front, .close-tix .stub, .stub-rail .stub').forEach((el) => { const r = el.getBoundingClientRect(); if (seen(r)) el.style.setProperty('--lit', litOf(r)) })
      // shadow casters: paper in view
      const Bs = []
      const add = (el, ang) => { if (Bs.length >= 14) return; const r = el.getBoundingClientRect(); if (!seen(r)) return; const st = el.closest('.stub'); if (st && st.classList.contains('drop') && parseFloat(getComputedStyle(st).opacity) < 0.6) return; Bs.push([r.left + r.width / 2, r.top + r.height / 2, el.offsetWidth / 2, el.offsetHeight / 2, ang || 0]) }
      for (const t of tickets.values()) { const tp = t.el.querySelector('.tp'); if (tp && t.el.style.opacity !== '0' && t.el.style.pointerEvents !== 'none' && t.y > -24) add(tp, t.th) }
      ROOT.querySelectorAll('.paper, .close-tix .sp, .tally .stub .sp').forEach((el) => add(el, el.classList.contains('paper') ? -0.021 : 0))
      const fl = ROOT.querySelector('#flip'); if (fl && Bs.length < 14) { const r = fl.getBoundingClientRect(); if (seen(r) && r.width > 4) Bs.push([r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2, 0]) }
      const Ts = []
      ROOT.querySelectorAll('.left > p, .hint, .sec-head p, .now, .k-head, .legend, .src-note, .close p').forEach((el) => { if (Ts.length >= 8) return; const r = el.getBoundingClientRect(); if (!seen(r) || !r.height) return; Ts.push([r.left + r.width / 2, r.top + r.height / 2, r.width / 2 + 8, r.height / 2 + 6]) })
      const TA = new Float32Array(32); Ts.forEach((t, i) => TA.set(t, i * 4)); gl.uniform4fv(u.T, TA); gl.uniform1i(u.nt, Ts.length)
      const nut = $('#nutrition').getBoundingClientRect(), src = $('#ranking').getBoundingClientRect(), endR = ROOT.querySelector('.closed-big')?.getBoundingClientRect()
      const na = src.bottom + scrollY - 40, nb = Math.max(na + 900, endR ? endR.top + scrollY - 80 : nut.top + scrollY + 1400)
      const de = ROOT
      gl.uniform1f(u.dusk, !de.dataset.theme && !de.dataset.wall && !matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0)
      gl.uniform1f(u.knee, Math.min(.9, Math.max(.05, (nut.top + scrollY + 120 - na) / (nb - na))))
      gl.uniform2f(u.res, W, H); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.scroll, scrollY)
      gl.uniform1f(u.na, na); gl.uniform1f(u.nb, nb)
      gl.uniform1f(u.grain, tweaks.grain / 7)
      gl.uniform1f(u.dark, ROOT.dataset.wall === 'night' || (!ROOT.dataset.wall && (ROOT.dataset.theme === 'dark' || (!ROOT.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches))) ? 1 : 0)
      gl.uniform3fv(u.wall, wall)
      gl.uniform3f(u.lc, 1.0, 0.74, 0.44)
      const LA = new Float32Array(24); Ls.forEach((l, i) => LA.set(l, i * 4)); gl.uniform4fv(u.L, LA); gl.uniform1i(u.nl, Ls.length)
      const BA = new Float32Array(56), AA = new Float32Array(14); Bs.forEach((b, i) => { BA.set(b.slice(0, 4), i * 4); AA[i] = b[4] }); gl.uniform4fv(u.B, BA); gl.uniform1fv(u.A, AA); gl.uniform1i(u.nb2, Bs.length)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (first) { first = false; ROOT.classList.add('gl') }
    }
    const draw = () => { if (!queued) { queued = true; requestAnimationFrame(frame) } }
    onWin('scroll', draw, { passive: true })
    onWin('resize', draw)
    new MutationObserver(draw).observe(ROOT, { attributes: true, attributeFilter: ['data-wall', 'data-theme', 'style'] })
    new MutationObserver(draw).observe($('#top'), { attributes: true, attributeFilter: ['class'] })
    return { draw, on: true }
  })()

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
      ROOT.querySelectorAll('main .clock').forEach((c) => { const m = c.textContent.match(/(\d\d):(\d\d)/); if (m) marks.push([c.getBoundingClientRect().top + scrollY, +m[1] * 60 + +m[2]]) })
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
    dock(); onWin('resize', dock)
    onWin('scroll', () => requestAnimationFrame(scenes), { passive: true })
    onWin('resize', () => requestAnimationFrame(scenes))
    requestAnimationFrame(scenes)
    onWin('scroll', () => { if (!q) { q = true; requestAnimationFrame(frame) } }, { passive: true })
    return {}
  })()

  // ---------- the mini rail: how the rail ranks, on an example kitchen ----------
  // Four stub tickets on a short chrome rail, ranked by the real finder for an
  // example kitchen. It plays a short script (a tab switch, labels going up,
  // one ticket reaching READY) until the visitor touches it, then it's theirs.
  // `rank(labels, mode)` resolves to the four examples in finder order (see
  // rules.ts: pickDemo); `examples` are those four with their card lengths.
  function MiniRail(section, rank, examples) {
    const stage = section.querySelector('.mini')
    const railEl = stage.querySelector('.mrail')
    const tapesEl = stage.querySelector('.dtapes')
    const input = stage.querySelector('#mini-add')
    const tabs = [...section.querySelectorAll('.ptab')]
    const means = section.querySelector('.means')
    const fticket = section.querySelector('.fticket ol')
    const slip = section.querySelector('.slip .items')
    const rules = [...section.querySelectorAll('.rule')]
    const bracket = section.querySelector('.bracket')
    const MEANS = { any: 'lots of recipes from what you have, fewest to buy first', most: 'one recipe that uses up as much of your kitchen as possible' }
    let labels = [...DEMO.start], mode = 'any', items = [], stopped = false, broken = false
    const still = () => reduced()

    // ---- stubs: same clip-and-pendulum as the hero tickets ----
    const stubs = new Map()
    for (const ex of examples) {
      const el = document.createElement('article')
      el.className = 'st'
      el.dataset.slug = ex.slug
      el.innerHTML = `<span class="clip"></span><div class="p"><span class="no">No --</span><h4>${esc(title(ex.name))}</h4><span class="meter"><i></i></span><span class="tb"></span><span class="stamp" aria-hidden="true">Ready</span></div>`
      railEl.appendChild(el)
      stubs.set(ex.slug, { el, x: 0, tx: 0, m: null, y: 0, th: 0, w: 0, h: 160, rank: -1, rest: (hash(ex.slug) - 0.5) * 0.05 })
    }
    const GAP = 18
    const stubW = () => (railEl.clientWidth - GAP * 3) / 4
    const slot = (i) => i * (stubW() + GAP)
    let running = false, last = 0
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      let busy = false
      const steps = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / steps, gain = swingGain()
      for (const t of stubs.values()) {
        for (let i = 0; i < steps; i++) {
          const s = motionAt(t, nowS() - dt + (i + 1) * h)
          t.x = s.p; if (s.done) t.m = null
          const L = 120
          const al = -(G / L) * Math.sin(t.th - t.rest) - DAMP * t.w + gain * (s.a / L) * Math.cos(t.th)
          t.w += al * h; t.th = Math.max(-0.45, Math.min(0.45, t.th + t.w * h))
        }
        t.el.style.width = stubW() + 'px'
        t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,${t.y}px,0) rotate(${t.th.toFixed(4)}rad)`
        if (t.m || Math.abs(t.th - t.rest) > 0.0008 || Math.abs(t.w) > 0.002) busy = true
      }
      if (busy) requestAnimationFrame(loop); else running = false
    }
    const go = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop) } }

    // ---- drawing ----
    function render(next, animate, provisional = false) {
      items = next
      next.forEach((d, i) => {
        const t = stubs.get(d.slug)
        if (!t) return
        const up = t.rank >= 0 && i < t.rank
        t.el.querySelector('.no').textContent = 'No ' + no2(i)
        t.el.querySelector('.meter i').style.width = provisional ? '0%' : Math.round((d.used ? (d.total - d.toBuy) / Math.max(1, d.total) : 0) * 100) + '%'
        t.el.querySelector('.tb').textContent = provisional ? '—' : d.toBuy === 0 ? 'nothing to buy' : `${d.toBuy} to buy`
        const wasReady = t.el.classList.contains('ready')
        t.el.classList.toggle('ready', !provisional && d.toBuy === 0)
        if (!animate || still() || t.rank < 0) { t.m = null; t.x = t.tx = slot(i); t.th = t.rest; t.w = 0 }
        else if (t.rank !== i) {
          t.el.classList.toggle('lift', up); t.el.style.zIndex = up ? 3 : 1
          moveTo(t, slot(i), 0.85, up ? 0 : 0.12)
          setTimeout(() => t.el.classList.remove('lift'), 700)
        }
        if (animate && !still() && d.toBuy === 0 && !wasReady) t.w += 2.2
        t.rank = i
      })
      go()
      // the Finder ticket and the to-buy slip print from the same order
      const lead = next[0]
      fticket.innerHTML = next.map((d, i) => `<li><b>${esc(title(d.name))}</b>${i === 0 && !provisional && lead.have ? `<span class="chips">${lead.have.map((n) => `<i>${esc(n)}</i>`).join('')}${(lead.need || []).map((n) => `<i class="m">${esc(n)}</i>`).join('')}</span>` : ''}</li>`).join('')
      slip.innerHTML = provisional || !lead.need ? `<span>${broken ? '—' : 'ranking…'}</span>` : lead.need.length ? lead.need.map((n) => `<span>${esc(n)}</span>`).join('') : '<span>nothing: it\'s ready</span>'
      for (const el of [fticket.closest('.fticket'), slip.closest('.slip')]) { el.classList.remove('feed'); void el.offsetWidth; if (animate && !still()) el.classList.add('feed') }
      // the rules for this tab, the bracket under the pair a rule decided
      const text = tieRules(mode)
      const used = new Set([0])
      let pair = -1
      for (let i = 0; i < next.length - 1; i++) { const r = decidingRule(next[i], next[i + 1], mode); used.add(r); if (pair < 0 && r > 0) pair = i }
      rules.forEach((r, i) => { r.textContent = text[i]; r.classList.toggle('off', !used.has(i)) })
      if (pair >= 0) { bracket.hidden = false; bracket.style.left = slot(pair) + 'px'; bracket.style.width = stubW() * 2 + GAP + 'px' } else bracket.hidden = true
      const live = $('#live'); if (live && animate && stopped && !provisional) live.textContent = `Example rail: No 01 is ${title(lead.name)}, ${lead.toBuy === 0 ? 'nothing' : lead.toBuy} to buy.`
    }
    function drawTapes(fresh) {
      tapesEl.innerHTML = labels.map((t) => `<button type="button" class="tape${t === fresh ? ' sticking' : ''}" data-t="${esc(t)}" style="--r:${((hash(t) - 0.5) * 6).toFixed(2)}deg" aria-label="${esc(t)}, take it down">${esc(t)}</button>`).join('')
    }
    function showMode(m, chosen = false) {
      mode = m
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.mode === m)))
      means.textContent = MEANS[m]
      if (chosen) { demoMode = m; renderCtas() }
    }

    // ---- the script, until someone takes over ----
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    function stop() {
      if (stopped) return
      stopped = true
      input.value = ''
      stage.classList.add('yours')
    }
    for (const t of ['pointerdown', 'focusin', 'keydown']) section.addEventListener(t, stop)
    async function step(s) {
      if (s.mode) showMode(s.mode)
      if (s.add) {
        if (!still()) { input.value = ''; for (const ch of s.add) { if (stopped) return; input.value += ch; await wait(120) } await wait(380) }
        if (stopped) return
        input.value = ''; labels = [...labels, s.add]; drawTapes(s.add)
      }
      if (s.drop) {
        const el = tapesEl.querySelector(`[data-t="${CSS.escape(s.drop)}"]`); if (el) el.classList.add('peeling')
        await wait(still() ? 0 : 300); if (stopped) return
        labels = labels.filter((x) => x !== s.drop); drawTapes()
      }
      const next = await rank(labels, mode)
      if (!stopped) render(next, true)
    }
    async function play() {
      while (!stopped) {
        await wait(1600)
        for (const s of DEMO.script) { if (stopped) return; await step(s); if (stopped) return; await wait(2600) }
        await wait(1400); if (stopped) return
        labels = [...DEMO.start]; showMode('any'); drawTapes()
        const first = await rank(labels, mode); if (!stopped) render(first, true)
      }
    }

    // ---- the visitor's turn ----
    let seq = 0
    async function rerank() {
      if (broken) return
      const my = ++seq
      try { const next = await rank(labels, mode); if (my === seq) render(next, true) } catch { /* keep the last good order */ }
    }
    tabs.forEach((t) => t.addEventListener('click', () => { if (broken || t.dataset.mode === mode) return; stop(); showMode(t.dataset.mode, true); rerank() }))
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || broken) return
      e.preventDefault()
      const v = input.value.trim().toLowerCase()
      input.value = ''
      if (!v || labels.includes(v)) return
      labels = [...labels, v]; drawTapes(v); rerank()
    })
    tapesEl.addEventListener('click', (e) => {
      const b = e.target.closest('.tape'); if (!b || broken) return
      labels = labels.filter((x) => x !== b.dataset.t); drawTapes(); rerank()
    })

    onWin('resize', () => {
      for (const t of stubs.values()) if (t.rank >= 0) { t.m = null; t.x = t.tx = slot(t.rank) }
      if (items.length) render(items, false, !ranked)
      go()
    })

    // ---- start: fetch every state of the script first, so playback never waits ----
    let ranked = false
    showMode('any'); drawTapes()
    render(pickDemo([], examples), false, true)
    const states = [[...DEMO.start]]
    for (const s of DEMO.script) { const prev = states[states.length - 1]; states.push(s.add ? [...prev, s.add] : s.drop ? prev.filter((x) => x !== s.drop) : prev) }
    // one at a time: the finder is shared with the hero, which asks first
    ;(async () => {
      render(await rank(labels, mode), false)
      ranked = true
      for (const l of states) for (const m of ['any', 'most']) await rank(l, m)
    })().then(() => {
      if (still()) return
      const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); if (!stopped) play() } }, { threshold: 0.35 })
      seen.observe(section)
    }, () => {
      broken = true
      render(items, false, true)
      stage.classList.add('broken')
      for (const el of [...tabs, input]) el.setAttribute('aria-disabled', 'true')
    })
  }

  // ---------- boot ----------
  function start() {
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
    onWin('resize', () => { if (!ranked) return; if (Math.abs(window.innerWidth - rw) > 2) { rw = window.innerWidth; renderRail(false); renderTallyReceipt() } placeLamps(); placeSideNotes() })
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (dead || !ranked) return; renderRail(false); placeLamps(); placeSideNotes() })
  }
  start()

  return () => {
    dead = true
    ac.abort()
    for (const w of watchers) w.disconnect()
  }
}
