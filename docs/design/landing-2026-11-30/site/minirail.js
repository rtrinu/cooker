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
  // A click always chooses the tab for the calls to action, even when
  // autoplay happened to be showing it already; only a change re-ranks.
  tabs.forEach((t) => t.addEventListener('click', () => {
    if (broken) return
    const changed = t.dataset.mode !== mode
    stop(); showMode(t.dataset.mode, true)
    if (changed) rerank()
  }))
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

  window.addEventListener('resize', () => {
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
