import type { LandingApi } from './data'

// Mounts the kitchen pass into `root` (which already holds its markup) and
// returns a function that stops everything it started.
export function mountLanding(root: HTMLElement, api: LandingApi): () => void
