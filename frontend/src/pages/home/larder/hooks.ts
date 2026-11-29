import { useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { getStats } from '../../../api/client'
import { plural } from '../matches'
import { useLiveMatches } from '../useLiveMatches'
import { usePantryDraft } from '../usePantryDraft'
import { useTweaks } from '../useTweaks'

// Everything an iteration needs: the pantry being built, the live matches
// and the number to show (the whole index until something is chosen).
export function useLarder(pageSize = 6) {
  const draft = usePantryDraft()
  const live = useLiveMatches(draft.pantry, pageSize)
  const stats = useQuery({ queryKey: ['stats'], queryFn: getStats })
  const indexTotal = stats.data?.recipes ?? 0
  const total = live.active ? (live.count ?? indexTotal) : indexTotal
  return { draft, live, total, indexTotal }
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
