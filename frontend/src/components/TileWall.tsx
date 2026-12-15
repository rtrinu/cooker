import { useEffect, useRef } from 'react'
import { WALL_FS, WALL_VS } from '../landing/wallShader.js'

// The front page's glazed tile wall behind the app pages: one fixed WebGL
// canvas, tiles in page space so they scroll with the page, a lamp over the
// page heading, and paper casting a soft shadow on the glaze. It is drawn
// only when the page scrolls, resizes or changes; with no WebGL the CSS wall
// under it (.wall) stays.
const WALL = [0x26 / 255, 0x13 / 255, 0x0a / 255]
const MAX_LIGHTS = 6
const MAX_TEXT = 8
const MAX_PAPER = 14

export default function TileWall({ onReady }: { onReady: (on: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current
    const gl = cv?.getContext('webgl', {
      antialias: false,
      alpha: false,
      powerPreference: 'low-power',
    })
    if (!cv || !gl) return
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)
      if (!s) return null
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
    }
    const vs = compile(gl.VERTEX_SHADER, WALL_VS)
    const fs = compile(gl.FRAGMENT_SHADER, WALL_FS)
    const pr = gl.createProgram()
    if (!vs || !fs || !pr) return
    gl.attachShader(pr, vs)
    gl.attachShader(pr, fs)
    gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return
    gl.useProgram(pr)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(pr, n)

    // Fixed for the app pages: after dark, no band of lights going out.
    gl.uniform3fv(U('uWall'), WALL)
    gl.uniform3f(U('uLC'), 1.0, 0.74, 0.44)
    gl.uniform1f(U('uDark'), 1)
    gl.uniform1f(U('uDusk'), 0)
    gl.uniform1f(U('uNightA'), 1e7)
    gl.uniform1f(U('uNightB'), 1e7 + 1)
    gl.uniform1f(U('uKnee'), 0.5)
    gl.uniform1f(U('uGrain'), 1)

    const view = { W: 0, H: 0, dpr: 1 }
    const size = () => {
      view.dpr = Math.min(1.5, window.devicePixelRatio || 1)
      view.W = window.innerWidth
      view.H = window.innerHeight
      cv.width = Math.round(view.W * view.dpr)
      cv.height = Math.round(view.H * view.dpr)
      gl.viewport(0, 0, cv.width, cv.height)
    }
    size()

    const seen = (r: DOMRect) => r.bottom > -200 && r.top < view.H + 200 && r.width > 0
    const state = { queued: false, first: true, frame: 0, live: true }
    const frame = () => {
      state.queued = false
      if (!state.live || gl.isContextLost()) return
      if (window.innerWidth !== view.W || window.innerHeight !== view.H) size()
      const page = document.querySelector('main')

      // the lamp hangs over the page heading, as the pass lamp does at home
      const lights = new Float32Array(MAX_LIGHTS * 4)
      let nl = 0
      const head = page?.querySelector('h1')?.getBoundingClientRect()
      if (head) {
        const rad = Math.min(720, view.W * 0.6)
        lights.set([Math.min(view.W * 0.28, head.left + 160), head.top - 150, 0.85, rad], 0)
        nl = 1
      }

      // glaze calms under the writing on the wall
      const text = new Float32Array(MAX_TEXT * 4)
      let nt = 0
      page?.querySelectorAll('h1, .text-lead').forEach((el) => {
        if (nt >= MAX_TEXT) return
        const r = el.getBoundingClientRect()
        if (!seen(r) || !r.height) return
        text.set([r.left + r.width / 2, r.top + r.height / 2, r.width / 2 + 8, r.height / 2 + 6], nt * 4)
        nt += 1
      })

      // paper in view throws a shadow away from the lamp
      const boxes = new Float32Array(MAX_PAPER * 4)
      let nb = 0
      page?.querySelectorAll<HTMLElement>('.paper').forEach((el) => {
        if (nb >= MAX_PAPER) return
        const r = el.getBoundingClientRect()
        if (!seen(r)) return
        boxes.set([r.left + r.width / 2, r.top + r.height / 2, el.offsetWidth / 2, el.offsetHeight / 2], nb * 4)
        nb += 1
      })

      gl.uniform2f(U('uRes'), view.W, view.H)
      gl.uniform1f(U('uDpr'), view.dpr)
      gl.uniform1f(U('uScroll'), window.scrollY)
      gl.uniform4fv(U('uL'), lights)
      gl.uniform1i(U('uNL'), nl)
      gl.uniform4fv(U('uT'), text)
      gl.uniform1i(U('uNT'), nt)
      gl.uniform4fv(U('uB'), boxes)
      gl.uniform1fv(U('uA'), new Float32Array(MAX_PAPER))
      gl.uniform1i(U('uNB'), nb)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (state.first) {
        state.first = false
        onReady(true)
      }
    }
    const draw = () => {
      if (!state.queued) {
        state.queued = true
        state.frame = requestAnimationFrame(frame)
      }
    }
    draw()
    window.addEventListener('scroll', draw, { passive: true })
    window.addEventListener('resize', draw)
    // the page below changes size and content as results load
    const resized = new ResizeObserver(draw)
    resized.observe(document.body)
    const changed = new MutationObserver(draw)
    changed.observe(document.body, { childList: true, subtree: true })
    return () => {
      // The context stays: React may mount this canvas again straight away
      // (it does in development), and a lost context can't be restored.
      state.live = false
      cancelAnimationFrame(state.frame)
      window.removeEventListener('scroll', draw)
      window.removeEventListener('resize', draw)
      resized.disconnect()
      changed.disconnect()
      onReady(false)
    }
  }, [onReady])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  )
}
