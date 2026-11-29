import type { ComponentType } from 'react'
import { usePageTitle } from '../../lib/usePageTitle'
import HeatVersion from './HeatVersion'
import LarderVersion from './LarderVersion'
import ShelfVersion from './ShelfVersion'
import TweakPanel from './TweakPanel'
import type { VersionId } from './themes'
import { useApplyTweaks, useTweaks } from './useTweaks'

const VIEWS: Record<VersionId, ComponentType> = {
  heat: HeatVersion,
  larder: LarderVersion,
  shelf: ShelfVersion,
}

// The landing page in one of three versions. The tweak panel (dev, or any
// URL with ?tweaks) switches between them and adjusts each live.
export default function HomePage() {
  usePageTitle()
  const { tweaks, set, resetLarder, showPanel } = useTweaks()
  useApplyTweaks(tweaks)
  const View = VIEWS[tweaks.version.id]

  return (
    <>
      <View key={tweaks.version.id} />
      {showPanel && (
        <TweakPanel tweaks={tweaks} set={set} resetLarder={resetLarder} />
      )}
    </>
  )
}
