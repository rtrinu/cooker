import { usePageTitle } from '../../lib/usePageTitle'
import LarderVersion from './LarderVersion'
import TweakPanel from './TweakPanel'
import { useApplyTweaks, useTweaks } from './useTweaks'

// The landing page: the Larder in one of nine iterations. The tweak panel
// (dev, or any URL with ?tweaks) switches between them and adjusts each live.
export default function HomePage() {
  usePageTitle()
  const { tweaks, set, resetLarder, showPanel } = useTweaks()
  useApplyTweaks(tweaks)

  return (
    <>
      <LarderVersion />
      {showPanel && (
        <TweakPanel tweaks={tweaks} set={set} resetLarder={resetLarder} />
      )}
    </>
  )
}
