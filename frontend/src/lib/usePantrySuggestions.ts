import { useQuery } from '@tanstack/react-query'
import { useDeferredValue } from 'react'
import { getIngredientSuggestions } from '../api/client'
import { currentTerm, suggestionNames } from './pantry'

// Suggestions for the term being typed in the pantry input. The data carries
// the term it was fetched for, since the deferred term can lag the input.
export function usePantrySuggestions(value: string, chosen: Set<string>) {
  const deferred = useDeferredValue(currentTerm(value))
  const suggestions = useQuery({
    queryKey: ['ingredient-suggestions', deferred],
    queryFn: async () => ({
      term: deferred,
      items: await getIngredientSuggestions(deferred),
    }),
    enabled: deferred.length >= 2,
    staleTime: 60_000,
  })
  const data = suggestions.data
  const names = data
    ? suggestionNames(
        data.items.map((item) => item.name),
        chosen,
        data.term,
      )
    : []
  return { names, term: data?.term ?? '' }
}
