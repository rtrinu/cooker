import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  larderTokens,
  readLarder,
  LARDER_PARAMS,
  type LarderTweaks,
} from './larder/options'

export type Motion = 'off' | 'calm' | 'lively'

export type Tweaks = {
  scale: number
  motion: Motion
  grain: boolean
  larder: LarderTweaks
}

const MOTIONS: Motion[] = ['off', 'calm', 'lively']
// Lively runs faster and travels further; calm is the designed default.
const MOTION_TIME: Record<Motion, string> = {
  off: '0',
  calm: '1',
  lively: '0.7',
}

function clampScale(raw: string | null) {
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0.8 && value <= 1.2 ? value : 1
}

// Tweaks live in the URL so any setup can be shared as a link.
export function useTweaks() {
  const [params, setParams] = useSearchParams()
  const motionParam = params.get('motion') as Motion
  // Keyed on the query string, so the parsed setup (and the effect that
  // applies it) only changes when the URL does.
  const query = params.toString()
  const larder = useMemo(
    () => readLarder(new URLSearchParams(query)),
    [query],
  )
  const tweaks: Tweaks = {
    scale: clampScale(params.get('scale')),
    motion: MOTIONS.includes(motionParam) ? motionParam : 'calm',
    grain: params.get('grain') !== 'off',
    larder,
  }

  function set(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value === null) {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  // Clears every Larder setting but the iteration being looked at.
  function resetLarder() {
    const next = new URLSearchParams(params)
    for (const key of LARDER_PARAMS) {
      if (key !== 'it') {
        next.delete(key)
      }
    }
    for (const key of ['scale', 'motion', 'grain']) {
      next.delete(key)
    }
    setParams(next, { replace: true })
  }

  const showPanel = import.meta.env.DEV || params.has('tweaks')
  return { tweaks, set, resetLarder, showPanel }
}

// Applies the Larder to <html> so the shared header and footer follow it,
// and restores the site's own look when the landing page unmounts.
export function useApplyTweaks({ scale, motion, grain, larder }: Tweaks) {
  useEffect(() => {
    const root = document.documentElement
    root.dataset.home = 'larder'
    root.dataset.motion = motion
    root.dataset.mark = larder.mark
    root.dataset.it = larder.iteration.id
    root.toggleAttribute('data-grain', grain)
    root.toggleAttribute('data-guides', larder.guides)
    const tokens: Record<string, string> = {
      ...larderTokens(larder),
      '--type-scale': String(scale),
      '--motion-time': MOTION_TIME[motion],
    }
    for (const [name, value] of Object.entries(tokens)) {
      root.style.setProperty(name, value)
    }
    return () => {
      delete root.dataset.home
      delete root.dataset.motion
      root.removeAttribute('data-grain')
      root.removeAttribute('data-guides')
      delete root.dataset.mark
      delete root.dataset.it
      for (const name of Object.keys(tokens)) {
        root.style.removeProperty(name)
      }
    }
  }, [scale, motion, grain, larder])
}
