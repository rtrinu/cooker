import type { FinderRecipe } from '../../api/client'
import { plural } from './matches'

// On phones the answer sits below the staples, so a bar pinned to the top
// carries the live count and the closest recipe while anything is chosen.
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
  if (!active) {
    return null
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="home-drop on-ink fixed inset-x-0 top-0 z-[60] flex min-h-14 items-center gap-3 bg-ink px-5 text-left text-field shadow-[0_8px_24px_-12px_rgb(0_0_0/0.5)] lg:hidden"
    >
      <span className="font-display text-title tabular-nums leading-none text-heat">
        {count.toLocaleString('en-US')}
      </span>
      <span className="min-w-0 flex-1 text-small leading-tight">
        <span className="block text-field/70">
          {plural(count, 'recipe', 'recipes')} within reach
        </span>
        {first && (
          <span className="block truncate font-semibold">
            Closest: {first.recipe.name}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="text-lead text-heat">
        →
      </span>
    </button>
  )
}
