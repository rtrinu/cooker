import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getFinder } from '../../api/client'

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timeout = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(timeout)
  }, [value, ms])
  return settled
}

// The top recipes for the pantry being typed, a beat after typing stops.
export function useLiveMatches(pantry: string, pageSize = 3) {
  const ingredients = useDebounced(pantry.trim(), 280)
  const query = useQuery({
    queryKey: ['finder', 'live', ingredients, pageSize],
    // "most" ranks recipes by how many of these ingredients they use, which
    // reads better here than one-ingredient recipes with nothing to buy.
    queryFn: () => getFinder({ ingredients, mode: 'most', pageSize }),
    enabled: ingredients.length > 0,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  })
  const active = ingredients.length > 0
  return {
    active,
    count: active ? query.data?.count : undefined,
    items: active ? (query.data?.items ?? []) : [],
    unmatched: active ? (query.data?.unmatched ?? []) : [],
    pending: active && query.isFetching,
  }
}
