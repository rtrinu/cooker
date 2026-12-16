import { useEffect, useRef, useState } from 'react'

const format = new Intl.NumberFormat('en-GB')

// A count that ticks up or down to its new value, like a counter turning
// over, instead of jumping. Without motion it just shows the value.
export default function TickingNumber({
  value,
  duration = 900,
  className,
  'aria-hidden': hidden,
}: {
  value: number
  duration?: number
  className?: string
  'aria-hidden'?: boolean
}) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    if (reduced || start === value) {
      from.current = value
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    const t0 = performance.now()
    const anim = { id: 0 }
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / duration)
      const eased = 1 - (1 - k) ** 3
      const next = Math.round(start + (value - start) * eased)
      from.current = next
      setShown(next)
      if (k < 1) anim.id = requestAnimationFrame(step)
    }
    anim.id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(anim.id)
  }, [value, duration])

  return <span aria-hidden={hidden} className={className}>{format.format(shown)}</span>
}
