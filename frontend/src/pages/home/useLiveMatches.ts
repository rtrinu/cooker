import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getFinder, type FinderRecipe } from '../../api/client'

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timeout = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(timeout)
  }, [value, ms])
  return settled
}

// Among recipes using the same number of pantry items, the one with least
// left to buy comes first, then the shorter list.
function closest(a: FinderRecipe, b: FinderRecipe) {
  return (
    b.matched_ingredients - a.matched_ingredients ||
    a.missing.length - b.missing.length ||
    a.total_ingredients - b.total_ingredients
  )
}

// The top recipes for the pantry being typed, a beat after typing stops.
// Fetches a wider page and re-ranks it, so ties do not fill the list.
export function useLiveMatches(pantry: string, pageSize = 3) {
  const ingredients = useDebounced(pantry.trim(), 280)
  const query = useQuery({
    queryKey: ['finder', 'live', ingredients],
    // "most" ranks recipes by how many of these ingredients they use, which
    // reads better here than one-ingredient recipes with nothing to buy.
    queryFn: () => getFinder({ ingredients, mode: 'most', pageSize: 24 }),
    enabled: ingredients.length > 0,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  })
  // Nothing typed means no answer yet, not the last pantry's answer.
  const data = ingredients ? query.data : undefined
  return {
    active: Boolean(ingredients),
    count: data?.count,
    items: [...(data?.items ?? [])].sort(closest).slice(0, pageSize),
    unmatched: data?.unmatched ?? [],
  }
}
