import '@fontsource-variable/fraunces'
import type { ComponentType } from 'react'
import LiveBar from './LiveBar'
import Almanac from './larder/iterations/Almanac'
import Box from './larder/iterations/Box'
import Contents from './larder/iterations/Contents'
import Index from './larder/iterations/Index'
import Ledger from './larder/iterations/Ledger'
import Margins from './larder/iterations/Margins'
import Pocket from './larder/iterations/Pocket'
import Shelf from './larder/iterations/Shelf'
import Spread from './larder/iterations/Spread'
import type { IterationId } from './larder/options'
import { LarderClose } from './larder/parts'
import { useLarder, useStickyHeader, type Larder } from './larder/hooks'
import { useTweaks } from './useTweaks'

const ITERATION_VIEWS: Record<
  IterationId,
  ComponentType<{ larder: Larder }>
> = {
  spread: Spread,
  index: Index,
  box: Box,
  contents: Contents,
  ledger: Ledger,
  margins: Margins,
  shelf: Shelf,
  almanac: Almanac,
  pocket: Pocket,
}

// The Larder theme in one of nine iterations. The pantry lives here, so what
// you have ticked survives switching iterations in the tweak panel.
export default function LarderVersion() {
  const { tweaks } = useTweaks()
  const larder = useLarder(6)
  useStickyHeader()
  const View = ITERATION_VIEWS[tweaks.larder.iteration.id]

  return (
    <>
      {/* Keyed so it watches the count of the iteration on screen. */}
      <LiveBar
        key={`bar-${tweaks.larder.iteration.id}`}
        active={larder.live.active}
        count={larder.total}
        first={larder.live.items[0]}
        onOpen={() => larder.draft.submit(larder.draft.pantry)}
      />
      <div key={tweaks.larder.iteration.id} className="home-rise">
        <View larder={larder} />
      </div>
      <LarderClose />
    </>
  )
}
