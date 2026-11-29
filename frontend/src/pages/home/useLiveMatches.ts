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

// Closest first, as the page promises: least left to buy, then the larger
// share of the recipe covered, then a shorter title (long ones are usually
// notes that leaked into the name).
function closest(a: FinderRecipe, b: FinderRecipe) {
  return (
    a.missing.length - b.missing.length ||
    b.pantry_coverage - a.pantry_coverage ||
    a.recipe.name.length - b.recipe.name.length
  )
}

// The top recipes for the pantry being typed, a beat after typing stops.
// Fetches a wider page and re-ranks it, so the closest ones surface.
export function useLiveMatches(pantry: string, pageSize = 3) {
  const ingredients = useDebounced(pantry.trim(), 150)
  const query = useQuery({
    queryKey: ['finder', 'live', ingredients],
    // "most" brings recipes that use more of the pantry into the page that
    // the re-rank then orders by what is left to buy.
    queryFn: () => getFinder({ ingredients, mode: 'most', pageSize: 24 }),
    enabled: ingredients.length > 0,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  })
  // Nothing typed means no answer yet, not the last pantry's answer.
  const data = ingredients ? query.data : undefined
  // While a new count loads, keep showing the last real one instead of
  // falling back to nothing (which read as "0 recipes").
  const [lastCount, setLastCount] = useState<number>()
  if (data?.count !== undefined && data.count !== lastCount) {
    setLastCount(data.count)
  }
  return {
    active: Boolean(ingredients),
    count: data?.count ?? lastCount,
    pending: query.isFetching,
    items: [...(data?.items ?? [])].sort(closest).slice(0, pageSize),
    unmatched: data?.unmatched ?? [],
  }
}
