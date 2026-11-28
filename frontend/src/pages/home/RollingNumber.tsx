import type { CSSProperties } from 'react'
import { useCountUp } from './motion'

// A counter whose digits flip in on the X axis with a short blur, like an
// odometer drum turning. Only digits that change re-enter; separators stay.
// Screen readers get the settled number once, not every step.
export default function RollingNumber({
  value,
  className = '',
  style,
}: {
  value: number
  className?: string
  style?: CSSProperties
}) {
  const shown = useCountUp(value)
  const text = shown.toLocaleString('en-US')
  const chars = [...text]

  return (
    <span
      className={`home-odometer inline-flex tabular-nums ${className}`}
      style={style}
      role="img"
      aria-label={value.toLocaleString('en-US')}
    >
      {chars.map((char, index) => {
        // Keyed by place value from the right, so a digit remounts (and
        // rolls) only when it changes.
        const place = chars.length - index
        return (
          <span
            key={`${place}-${char}`}
            aria-hidden="true"
            className="home-roll inline-block"
            style={{ '--i': place } as CSSProperties}
          >
            {char}
          </span>
        )
      })}
    </span>
  )
}
