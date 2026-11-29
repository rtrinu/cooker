import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { motionTime } from './motion'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

// Width of one figure in the element's own font, so a resting drum is as
// wide as its digit (a "1" does not leave a hole beside it).
function figureWidth(element: HTMLElement, figure: string) {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) {
    return undefined
  }
  const style = getComputedStyle(element)
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  return context.measureText(figure).width
}

// One drum: a strip of 0–9 that slides to its digit. While it turns it tips
// back on the X axis and blurs, then lands sharp and upright. While the
// answer is still coming it keeps spinning, so a tick moves it at once.
function Drum({
  digit,
  place,
  spinning,
}: {
  digit: number
  place: number
  spinning: boolean
}) {
  const drum = useRef<HTMLSpanElement>(null)
  const previous = useRef(digit)
  const [width, setWidth] = useState<number>()

  useLayoutEffect(() => {
    if (drum.current) {
      setWidth(figureWidth(drum.current, String(digit)))
    }
  }, [digit])

  useLayoutEffect(() => {
    const travel = Math.abs(digit - previous.current)
    previous.current = digit
    const time = motionTime()
    if (travel === 0 || time === 0 || !drum.current) {
      return
    }
    drum.current.animate(
      [
        { transform: 'rotateX(0deg)', filter: 'blur(0px)' },
        {
          transform: 'rotateX(-28deg)',
          filter: `blur(${Math.min(3.5, 1 + travel * 0.4)}px)`,
          offset: 0.35,
        },
        { transform: 'rotateX(0deg)', filter: 'blur(0px)' },
      ],
      {
        duration: 600 * time,
        delay: place * 40 * time,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      },
    )
  }, [digit, place])

  return (
    <span
      ref={drum}
      className={`home-drum ${spinning ? 'home-drum-spinning' : ''}`}
      style={{ width }}
      aria-hidden="true"
    >
      <span
        className="home-drum-strip"
        style={
          {
            transform: `translateY(${-digit}em)`,
            '--i': place,
          } as CSSProperties
        }
      >
        {DIGITS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </span>
    </span>
  )
}

// A counter that rolls each digit on its own drum, right-most first, from the
// old value straight to the new one. Screen readers get the number once.
export default function RollingNumber({
  value,
  spinning = false,
}: {
  value: number
  spinning?: boolean
}) {
  const chars = [...value.toLocaleString('en-US')]
  return (
    <span
      className="home-odometer"
      role="img"
      aria-label={value.toLocaleString('en-US')}
    >
      {chars.map((char, index) => {
        const place = chars.length - index
        return /\d/.test(char) ? (
          <Drum
            key={place}
            digit={Number(char)}
            place={place - 1}
            spinning={spinning}
          />
        ) : (
          <span key={place} aria-hidden="true">
            {char}
          </span>
        )
      })}
    </span>
  )
}
