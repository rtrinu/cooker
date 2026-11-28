import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ButtonStatus } from '../components/Button'

const SUCCESS_MS = 1600

export type SearchProgress =
  | { phase: 'idle' }
  | { phase: 'waiting'; target: string; reached: boolean }
  | { phase: 'success' }

// `key` is the URL search string the page currently shows results for, and a
// waiting `target` is the one the user submitted. Both come from
// URLSearchParams#toString(), so their encodings match.
export type SearchSnapshot = {
  key: string
  isFetching: boolean
  isError: boolean
}

// Decides whether a submitted search has settled. Returns the same progress
// object when nothing changes, so callers can skip a state update by identity.
export function settleSearch(
  progress: SearchProgress,
  snapshot: SearchSnapshot,
): { progress: SearchProgress; scroll: boolean } {
  if (progress.phase !== 'waiting') {
    return { progress, scroll: false }
  }
  // Navigations run in a transition, so the first render after a submit can
  // still show the old URL and its finished query: wait for the URL to match.
  // Once it has matched, a different URL means the user moved on (a tab, a
  // page, Back) before the results came in, so the search is abandoned.
  if (snapshot.key !== progress.target) {
    return progress.reached
      ? { progress: { phase: 'idle' }, scroll: false }
      : { progress, scroll: false }
  }
  if (snapshot.isFetching) {
    return progress.reached
      ? { progress, scroll: false }
      : { progress: { ...progress, reached: true }, scroll: false }
  }
  return {
    progress: snapshot.isError ? { phase: 'idle' } : { phase: 'success' },
    scroll: true,
  }
}

const STATUS: Record<SearchProgress['phase'], ButtonStatus> = {
  idle: 'idle',
  waiting: 'loading',
  success: 'success',
}

// Drives a search button: loading from `track` until the submitted search
// settles, then scrolls the results into view and shows success briefly.
export function useSearchFeedback<T extends HTMLElement = HTMLElement>(
  snapshot: SearchSnapshot,
  initialTarget?: string | null,
): {
  status: ButtonStatus
  resultsRef: RefObject<T | null>
  track: (target: string) => void
} {
  const resultsRef = useRef<T | null>(null)
  const [state, setState] = useState<{
    progress: SearchProgress
    scrolls: number
  }>(() => ({
    progress: initialTarget
      ? { phase: 'waiting', target: initialTarget, reached: false }
      : { phase: 'idle' },
    scrolls: 0,
  }))
  const { progress, scrolls } = state

  // Settle during render, as the query state arrives, rather than in an effect.
  const next = settleSearch(progress, snapshot)
  if (next.progress !== progress) {
    setState({
      progress: next.progress,
      scrolls: scrolls + Number(next.scroll),
    })
  }

  useEffect(() => {
    if (scrolls === 0) {
      return
    }
    // RouteMain resets the scroll to the top in a parent effect, which runs
    // after this one in the same commit; scroll on the next frame so it wins.
    const frame = requestAnimationFrame(() =>
      resultsRef.current?.scrollIntoView({ block: 'start' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [scrolls])

  useEffect(() => {
    if (progress.phase !== 'success') {
      return
    }
    const timeout = window.setTimeout(
      () =>
        setState((current) => ({ ...current, progress: { phase: 'idle' } })),
      SUCCESS_MS,
    )
    return () => window.clearTimeout(timeout)
  }, [progress])

  const track = useCallback((target: string) => {
    setState((current) => ({
      ...current,
      progress: { phase: 'waiting', target, reached: false },
    }))
  }, [])

  return { status: STATUS[progress.phase], resultsRef, track }
}
