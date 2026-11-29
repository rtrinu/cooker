import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { motionTime } from './motion'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

// One drum: a strip of 0–9 that slides to its digit. While it turns, the
// drum tips back on the X axis and blurs, then lands sharp and upright.
function Drum({ digit, place }: { digit: number; place: number }) {
  const tilt = useRef<HTMLSpanElement>(null)
  const previous = useRef(digit)

  useLayoutEffect(() => {
    const travel = Math.abs(digit - previous.current)
    previous.current = digit
    const time = motionTime()
    if (travel === 0 || time === 0 || !tilt.current) {
      return
    }
    tilt.current.animate(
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
        duration: 720 * time,
        delay: place * 60 * time,
        easing: 'cubic-bezier(.2,.9,.25,1)',
      },
    )
  }, [digit, place])

  return (
    <span ref={tilt} className="home-drum" aria-hidden="true">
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
export default function RollingNumber({ value }: { value: number }) {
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
          <Drum key={place} digit={Number(char)} place={place - 1} />
        ) : (
          <span key={place} aria-hidden="true">
            {char}
          </span>
        )
      })}
    </span>
  )
}
