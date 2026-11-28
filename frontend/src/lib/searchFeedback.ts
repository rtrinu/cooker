export type SearchProgress =
  | { phase: 'idle' }
  | { phase: 'waiting'; target: string }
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
  // Navigations run in a transition, so the first render after a submit can
  // still show the old URL and its finished query: wait for the URL to match.
  if (
    progress.phase !== 'waiting' ||
    snapshot.key !== progress.target ||
    snapshot.isFetching
  ) {
    return { progress, scroll: false }
  }
  return {
    progress: snapshot.isError ? { phase: 'idle' } : { phase: 'success' },
    scroll: true,
  }
}
