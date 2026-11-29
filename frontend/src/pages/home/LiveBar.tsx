import { useEffect, useState } from 'react'
import type { FinderRecipe } from '../../api/client'
import { clean, plural } from './matches'
import RollingNumber from './RollingNumber'

// True once the site header has scrolled out of view.
function usePastHeader() {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const header = document.querySelector('header')
    if (!header) {
      return
    }
    const observer = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting),
    )
    observer.observe(header)
    return () => observer.disconnect()
  }, [])
  return past
}

// On phones the answer sits below the staples, so once the header scrolls
// away a bar pinned to the top carries the live count and closest recipe.
export default function LiveBar({
  active,
  count,
  first,
  onOpen,
}: {
  active: boolean
  count: number
  first?: FinderRecipe
  onOpen: () => void
}) {
  const past = usePastHeader()
  if (!active || !past) {
    return null
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="home-drop on-ink fixed inset-x-0 top-0 z-[60] flex min-h-16 items-center gap-3 bg-ink px-5 py-2 text-left text-field shadow-[0_8px_24px_-12px_rgb(0_0_0/0.5)] lg:hidden"
    >
      <span className="font-display text-title leading-none text-heat">
        <RollingNumber value={count} />
      </span>
      <span className="min-w-0 flex-1 text-small leading-tight">
        <span className="block text-field/70">
          {plural(count, 'recipe uses', 'recipes use')} something you have
        </span>
        {first && (
          <span className="line-clamp-2 font-semibold">
            Closest: {clean(first.recipe.name)}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="text-lead text-heat">
        →
      </span>
    </button>
  )
}
