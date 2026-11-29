import { useQueries, useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { getFinder, getStats } from '../../../api/client'
import { plural } from '../matches'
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
