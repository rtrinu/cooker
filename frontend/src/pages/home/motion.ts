import { useEffect, useRef, useState, type CSSProperties } from 'react'

// Staggers a list's entrance: each item starts a beat after the last.
export function stagger(index: number) {
  return { '--i': index } as CSSProperties
}

// Font size that follows the tweak panel's type scale.
export function scaled(token: string) {
  return { fontSize: `calc(var(${token}) * var(--type-scale, 1))` }
}

function motionTime() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 0
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(
    '--motion-time',
  )
  return raw.trim() === '' ? 1 : Number(raw)
}

// Counts from the shown number to the new one with a slow-out curve, so a
// changing total reads as movement, not a flicker. Jumps when motion is off.
export function useCountUp(target: number) {
  const [shown, setShown] = useState(target)
  const from = useRef(target)

  useEffect(() => {
    const start = from.current
    const duration = 700 * motionTime()
    const frame = { id: 0 }
    const lastStep = { at: 0 }
    const began = performance.now()
    const step = (now: number) => {
      const t = duration > 0 ? Math.min(1, (now - began) / duration) : 1
      const eased = 1 - (1 - t) ** 4
      const value = Math.round(start + (target - start) * eased)
      // Step about every 110 ms, not every frame, so each step is a
      // readable turn of the drum rather than a blur of numbers.
      if (t === 1 || now - lastStep.at >= 110) {
        lastStep.at = now
        from.current = value
        setShown(value)
      }
      if (t < 1) {
        frame.id = requestAnimationFrame(step)
      }
    }
    frame.id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame.id)
  }, [target])

  return shown
}
