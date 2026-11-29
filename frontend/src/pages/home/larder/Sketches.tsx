import { useEffect, useRef, useState, type CSSProperties } from 'react'

// Pencil drawings for the three notes. Each path draws itself the first
// time the drawing scrolls into view, one stroke after another, the way a
// hand would (straight-ahead action); accent strokes come last (secondary
// action).

type Stroke = { d: string; accent?: boolean; fill?: boolean }

const LIST: Stroke[] = [
  // A scrap torn from a pad, and the list on it.
  { d: 'M70 92 96 82l26 11 28-12 28 11 32-10 30 11 30-12 30 10 30-6V420H70Z' },
  { d: 'M104 150c26-9 48 8 76-2s48-8 82 2' },
  { d: 'M104 200c22-8 54 8 84-2s50-7 96 3' },
  { d: 'M104 250c34-9 62 9 104-4' },
  { d: 'M104 300c24-7 44 6 70-1' },
  { d: 'M82 146l7 7 13-16', accent: true },
  { d: 'M82 196l7 7 13-16', accent: true },
  // The pencil left across it.
  { d: 'M206 446 336 316l18 18-130 130Z' },
  { d: 'M206 446l-14 30 32-12' },
  { d: 'M196 466l-4 10 10-4', accent: true, fill: true },
  { d: 'M322 330l18 18' },
]

const BOOK: Stroke[] = [
  { d: 'M200 112C160 92 110 90 58 104v208c52-14 102-12 142 6Z' },
  { d: 'M200 112c40-20 90-22 142-8v208c-52-14-102-12-142 6' },
  { d: 'M200 112v206' },
  { d: 'M84 144c32-7 66-6 94 4' },
  { d: 'M84 176c30-6 64-5 94 4' },
  { d: 'M84 208c32-7 60-5 94 4' },
  { d: 'M84 240c20-4 40-4 58 0' },
  { d: 'M222 148c28-10 62-11 94-4' },
  { d: 'M222 180c30-9 60-10 94-4' },
  { d: 'M222 212c26-8 52-9 76-5' },
  // The ribbon marking the page.
  { d: 'M262 98v262l10-12 10 12V100', accent: true },
]

const POT: Stroke[] = [
  { d: 'M84 252h232' },
  { d: 'M96 252h208l-13 156c-2 16-12 24-27 24H136c-15 0-25-8-27-24Z' },
  { d: 'M106 240c36-36 152-36 188 0' },
  { d: 'M188 214c0-18 24-18 24 0' },
  { d: 'M96 272c-28 0-32 30 2 30' },
  { d: 'M304 272c28 0 32 30-2 30' },
  { d: 'M56 448h288' },
  // Steam, last and lightest.
  { d: 'M160 182c-22-20 20-36-2-62-16-20 16-30 6-52', accent: true },
  { d: 'M208 176c-20-24 22-40 2-68', accent: true },
  { d: 'M254 182c-18-20 18-34 2-58', accent: true },
]

const SKETCHES = { list: LIST, book: BOOK, pot: POT } as const

// True from the first time the element is mostly on screen.
function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element || seen) {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold: 0.45 },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [seen])
  return { ref, seen }
}

export default function Sketch({
  name,
  label,
  ratio,
}: {
  name: keyof typeof SKETCHES
  label: string
  ratio: string
}) {
  const { ref, seen } = useSeen<HTMLDivElement>()
  const strokes = SKETCHES[name]
  const square = name === 'book'
  return (
    <div
      ref={ref}
      className={`sketch grid place-items-center max-sm:mx-auto max-sm:w-[15rem] ${ratio}`}
      data-drawn={seen ? '' : undefined}
    >
      <svg
        viewBox={square ? '0 30 400 360' : '0 40 400 460'}
        role="img"
        aria-label={label}
        className="h-full w-full overflow-visible"
      >
        {/* The pencil underdrawing: always there, so the page is never
            blank, and the ink goes over it. */}
        <g aria-hidden="true" className="text-ink opacity-[0.16]">
          {strokes.map((stroke) => (
            <path
              key={`under-${stroke.d}`}
              d={stroke.d}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
        {strokes.map((stroke, index) => (
          <path
            key={stroke.d}
            d={stroke.d}
            pathLength={1}
            fill={stroke.fill ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={`ink ${stroke.accent ? 'text-accent' : 'text-ink'}`}
            style={{ '--i': index } as CSSProperties}
          />
        ))}
      </svg>
    </div>
  )
}
