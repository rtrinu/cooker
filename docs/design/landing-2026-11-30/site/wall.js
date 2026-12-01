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
  if (!gl) { document.documentElement.classList.add('nogl'); return { draw() {}, on: false } }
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
  if (!vs || !fs) { document.documentElement.classList.add('nogl'); return { draw() {}, on: false } }
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { draw() {}, on: false }
  gl.useProgram(pr)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n) => gl.getUniformLocation(pr, n)
  const u = { dusk: U('uDusk'), knee: U('uKnee'), T: U('uT'), nt: U('uNT'), res: U('uRes'), dpr: U('uDpr'), scroll: U('uScroll'), na: U('uNightA'), nb: U('uNightB'), grain: U('uGrain'), dark: U('uDark'), wall: U('uWall'), lc: U('uLC'), L: U('uL'), nl: U('uNL'), B: U('uB'), A: U('uA'), nb2: U('uNB') }
  document.body.prepend(cv)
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
  document.body.appendChild(probe)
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
    if (sc.classList.contains('close-hang')) { const end = document.querySelector('.closed-big'); return !end || end.getBoundingClientRect().top > H * 0.62 }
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
    document.querySelectorAll('.set-lamp').forEach((l) => push(l, 0.7, 380))
    push($('.close-lamp'), 0.85, 420)
    // the lamps warm the paper they hang under
    const litOf = (r) => { let v = 0; for (const L of Ls) { const dx = L[0] - (r.left + r.width / 2), dy = L[1] - r.top; v = Math.max(v, L[2] * Math.exp(-(dx * dx + dy * dy) / (L[3] * L[3] * 1.1))) } return Math.min(1.2, v).toFixed(3) }
    for (const t of tickets.values()) t.el.style.setProperty('--lit', litOf(t.el.getBoundingClientRect()))
    document.querySelectorAll('.paper, #panel, .flip .front, .close-tix .stub, .stub-rail .stub').forEach((el) => { const r = el.getBoundingClientRect(); if (seen(r)) el.style.setProperty('--lit', litOf(r)) })
    // shadow casters: paper in view
    const Bs = []
    const add = (el, ang) => { if (Bs.length >= 14) return; const r = el.getBoundingClientRect(); if (!seen(r)) return; const st = el.closest('.stub'); if (st && st.classList.contains('drop') && parseFloat(getComputedStyle(st).opacity) < 0.6) return; Bs.push([r.left + r.width / 2, r.top + r.height / 2, el.offsetWidth / 2, el.offsetHeight / 2, ang || 0]) }
    for (const t of tickets.values()) { const tp = t.el.querySelector('.tp'); if (tp && t.el.style.opacity !== '0' && t.el.style.pointerEvents !== 'none' && t.y > -24) add(tp, t.th) }
    document.querySelectorAll('.paper, .close-tix .sp, .tally .stub .sp').forEach((el) => add(el, el.classList.contains('paper') ? -0.021 : 0))
    const fl = document.getElementById('flip'); if (fl && Bs.length < 14) { const r = fl.getBoundingClientRect(); if (seen(r) && r.width > 4) Bs.push([r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2, 0]) }
    const Ts = []
    document.querySelectorAll('.left > p, .hint, .sec-head p, .now, .k-head, .legend, .src-note, .close p').forEach((el) => { if (Ts.length >= 8) return; const r = el.getBoundingClientRect(); if (!seen(r) || !r.height) return; Ts.push([r.left + r.width / 2, r.top + r.height / 2, r.width / 2 + 8, r.height / 2 + 6]) })
    const TA = new Float32Array(32); Ts.forEach((t, i) => TA.set(t, i * 4)); gl.uniform4fv(u.T, TA); gl.uniform1i(u.nt, Ts.length)
    const nut = $('#nutrition').getBoundingClientRect(), src = $('#sources').getBoundingClientRect(), endR = document.querySelector('.closed-big')?.getBoundingClientRect()
    const na = src.bottom + scrollY - 40, nb = Math.max(na + 900, endR ? endR.top + scrollY - 80 : nut.top + scrollY + 1400)
    const de = document.documentElement
    gl.uniform1f(u.dusk, !de.dataset.theme && !de.dataset.wall && !matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0)
    gl.uniform1f(u.knee, Math.min(.9, Math.max(.05, (nut.top + scrollY + 120 - na) / (nb - na))))
    gl.uniform2f(u.res, W, H); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.scroll, scrollY)
    gl.uniform1f(u.na, na); gl.uniform1f(u.nb, nb)
    gl.uniform1f(u.grain, tweaks.grain / 7)
    gl.uniform1f(u.dark, document.documentElement.dataset.wall === 'night' || (!document.documentElement.dataset.wall && (document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches))) ? 1 : 0)
    gl.uniform3fv(u.wall, wall)
    gl.uniform3f(u.lc, 1.0, 0.74, 0.44)
    const LA = new Float32Array(24); Ls.forEach((l, i) => LA.set(l, i * 4)); gl.uniform4fv(u.L, LA); gl.uniform1i(u.nl, Ls.length)
    const BA = new Float32Array(56), AA = new Float32Array(14); Bs.forEach((b, i) => { BA.set(b.slice(0, 4), i * 4); AA[i] = b[4] }); gl.uniform4fv(u.B, BA); gl.uniform1fv(u.A, AA); gl.uniform1i(u.nb2, Bs.length)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (first) { first = false; document.documentElement.classList.add('gl') }
  }
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(frame) } }
  addEventListener('scroll', draw, { passive: true })
  addEventListener('resize', draw)
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-wall', 'data-theme', 'style'] })
  new MutationObserver(draw).observe($('#top'), { attributes: true, attributeFilter: ['class'] })
  return { draw, on: true }
})()
