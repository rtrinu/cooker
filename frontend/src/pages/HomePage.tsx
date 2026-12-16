import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import '@fontsource-variable/fraunces/full'
import '@fontsource-variable/fraunces/full-italic'
import '@fontsource/big-shoulders-stencil-display/900'
import '@fontsource-variable/bricolage-grotesque/standard'
import '@fontsource/caveat-brush'
import '@fontsource/space-mono/400'
import '@fontsource/space-mono/700'
import '@fontsource-variable/doto'
import { mountLanding } from '../landing/engine.js'
import { loadLandingApi } from '../landing/data'
import markup from '../landing/markup.html?raw'
import '../landing/landing.css'
import '../landing/host.css'
import { usePageTitle } from '../lib/usePageTitle'

// The labels the page offers to put up next, closest-to-a-recipe first.
const STAPLES = ['golden raisins', 'red wine vinegar', 'eggs', 'rice', 'chicken', 'black beans', 'pasta', 'carrots', 'sweet potatoes', 'cheese', 'lentils', 'quinoa', 'corn', 'lime', 'tortillas', 'celery']

// The front page is the kitchen pass: a live rail of recipe tickets ranked by
// the app's finder. React owns this root and nothing inside it; the pass's
// own script draws and redraws the markup.
export default function HomePage() {
  usePageTitle()
  const root = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el) return
    let stop: (() => void) | undefined
    const life = new AbortController()
    el.innerHTML = markup
    loadLandingApi(STAPLES).then(
      (api) => {
        if (!life.signal.aborted) stop = mountLanding(el, api)
      },
      () => {
        if (life.signal.aborted) return
        el.classList.add('offline')
        setFailed(true)
      },
    )
    return () => {
      life.abort()
      stop?.()
      el.innerHTML = ''
      el.className = 'landing'
      el.removeAttribute('style')
      for (const a of Array.from(el.attributes)) if (a.name.startsWith('data-')) el.removeAttribute(a.name)
    }
  }, [])

  // Links into the app stay inside the app.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target as HTMLElement).closest('a')
    const href = link?.getAttribute('href')
    if (!link || !href || !href.startsWith('/') || link.target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    navigate(href)
  }

  return (
    <>
      <div ref={root} className="landing" onClick={onClick} />
      {failed && (
        <p role="alert" className="landing-offline">
          <b>The kitchen is closed for now</b>
          Cooker's recipes didn't load. Refresh to try again, or browse{' '}
          <Link to="/recipes">all recipes</Link>.
        </p>
      )}
    </>
  )
}
