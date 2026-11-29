import { useEffect, useState } from 'react'
import type { FinderRecipe } from '../../api/client'
import { clean, plural } from './matches'
import RollingNumber from './RollingNumber'

// True while the page's big count is off screen. The header stays put on
// the landing, so the count, not the header, decides when the bar helps.
function useCountHidden() {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const count = document.querySelector('[data-hero-count]')
    if (!count) {
      return
    }
    const observer = new IntersectionObserver(([entry]) =>
      setHidden(!entry.isIntersecting),
    )
    observer.observe(count)
    return () => observer.disconnect()
  }, [])
  return hidden
}

// On phones the answer can sit below the staples, so while the big count is
// off screen a bar under the header carries the count and closest recipe.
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
  const hidden = useCountHidden()
  if (!active || !hidden) {
    return null
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ top: 'var(--header-h, 0px)' }}
      className="home-drop on-ink fixed inset-x-0 z-40 flex min-h-16 items-center gap-3 bg-ink px-5 py-2 text-left text-field shadow-[0_8px_24px_-12px_rgb(0_0_0/0.5)] lg:hidden"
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
