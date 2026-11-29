import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  larderTokens,
  readLarder,
  LARDER_PARAMS,
  type LarderTweaks,
} from './larder/options'
import { findVersion, type Accent, type Version } from './themes'

export type Motion = 'off' | 'calm' | 'lively'

export type Tweaks = {
  version: Version
  accent: Accent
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
  const version = findVersion(params.get('v'))
  const accent =
    version.accents.find((item) => item.id === params.get('accent')) ??
    version.accents[0]
  const motionParam = params.get('motion') as Motion
  const larder = useMemo(() => readLarder(params), [params])
  const tweaks: Tweaks = {
    version,
    accent,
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
    if (key === 'v') {
      next.delete('accent')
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

// Applies the version to <html> so the shared header and footer follow it,
// and restores the site's own look when the landing page unmounts.
export function useApplyTweaks({
  version,
  accent,
  scale,
  motion,
  grain,
  larder,
}: Tweaks) {
  useEffect(() => {
    const root = document.documentElement
    root.dataset.home = version.id
    root.dataset.motion = motion
    root.toggleAttribute('data-grain', grain)
    const isLarder = version.id === 'larder'
    if (isLarder) {
      root.dataset.mark = larder.mark
      root.dataset.it = larder.iteration.id
    }
    root.toggleAttribute('data-guides', isLarder && larder.guides)
    const tokens: Record<string, string> = {
      ...accent.tokens,
      ...(isLarder ? larderTokens(larder) : {}),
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
  }, [version, accent, scale, motion, grain, larder])
}
