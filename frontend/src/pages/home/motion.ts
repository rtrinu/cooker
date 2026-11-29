import type { CSSProperties } from 'react'

// Staggers a list's entrance: each item starts a beat after the last.
export function stagger(index: number) {
  return { '--i': index } as CSSProperties
}

// Font size that follows the tweak panel's type scale.
export function scaled(token: string) {
  return { fontSize: `calc(var(${token}) * var(--type-scale, 1))` }
}

export function motionTime() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 0
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(
    '--motion-time',
  )
  return raw.trim() === '' ? 1 : Number(raw)
}
