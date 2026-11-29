import { useQueries, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { getFinder, getStats } from '../../../api/client'
import { plural } from '../matches'
import { motionTime } from '../motion'
import { useLiveMatches } from '../useLiveMatches'
import { usePantryDraft } from '../usePantryDraft'
import { useTweaks } from '../useTweaks'

// Everything an iteration needs: the pantry being built, the live matches
// and the number to show (the whole index until something is chosen).
export const EXAMPLE = 'Onion, Garlic, Tomato'

export function useLarder(pageSize = 6) {
  const draft = usePantryDraft()
  const live = useLiveMatches(draft.pantry, pageSize)
  // Before anything is chosen, what a common start opens, shown as an
  // example rather than an empty page.
  const example = useLiveMatches(live.active ? '' : EXAMPLE, pageSize)
  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })
  const indexTotal = stats.data?.recipes ?? 0
  const total = live.active ? (live.count ?? indexTotal) : indexTotal
  return { draft, live, example, total, indexTotal }
}

export type Larder = ReturnType<typeof useLarder>

export function useMark() {
  return useTweaks().tweaks.larder.mark
}

// Spacing that follows the density tweak.
export function y(rem: number) {
  return { '--y': `${rem}rem` } as CSSProperties
}

export function gap(rem: number) {
  return { '--gap': `${rem}rem` } as CSSProperties
}

export function recipes(count: number) {
  return plural(count, 'recipe', 'recipes')
}

// How many recipes use each name: an index's page numbers. One small query
// per name, cached for the session.
export function useNameCounts(names: readonly string[]) {
  const results = useQueries({
    queries: names.map((name) => ({
      queryKey: ['finder', 'count', name],
      queryFn: () => getFinder({ ingredients: name, mode: 'any', pageSize: 1 }),
      staleTime: Infinity,
    })),
  })
  return Object.fromEntries(
    names.map((name, index) => [name, results[index].data?.count]),
  ) as Record<string, number | undefined>
}

// Counts up from 0 to the first total the page gets, then hands over (null)
// to the rolling drums for every later change. Exponential ease-out: it
// races off the mark and settles into the number (slow out). A change
// mid-count, or reduced motion, skips straight to the drums.
export function useCountUp(target: number) {
  const [shown, setShown] = useState<number | null>(() =>
    motionTime() > 0 ? 0 : null,
  )
  const done = useRef(shown === null)
  const frame = useRef(0)
  useEffect(() => {
    if (done.current || target <= 0) {
      return
    }
    const duration = 1600 * motionTime()
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = progress === 1 ? 1 : 1 - 2 ** (-10 * progress)
      setShown(Math.round(eased * target))
      if (progress < 1) {
        frame.current = requestAnimationFrame(step)
      } else {
        done.current = true
        setShown(null)
      }
    }
    frame.current = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame.current)
      if (!done.current) {
        done.current = true
        setShown(null)
      }
    }
  }, [target])
  return shown
}

// The site header follows the page on the landing. Its height goes on
// <html> as --header-h so sticky columns sit below it, and data-scrolled /
// data-deep mark when the page has moved (a hairline appears) and when the
// hero has gone (Almanac's nameplate returns to the header).
export function useStickyHeader() {
  useEffect(() => {
    const root = document.documentElement
    const header = document.querySelector('header')
    if (!header) {
      return
    }
    const resize = new ResizeObserver(() => {
      root.style.setProperty('--header-h', `${header.offsetHeight}px`)
    })
    resize.observe(header)
    const onScroll = () => {
      root.toggleAttribute('data-scrolled', window.scrollY > 8)
      root.toggleAttribute('data-deep', window.scrollY > 320)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      resize.disconnect()
      window.removeEventListener('scroll', onScroll)
      root.removeAttribute('data-scrolled')
      root.removeAttribute('data-deep')
      root.style.removeProperty('--header-h')
    }
  }, [])
}
