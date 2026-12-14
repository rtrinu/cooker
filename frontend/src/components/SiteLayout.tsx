import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

const navItems = [
  { to: '/recipes', label: 'Recipes' },
  { to: '/data', label: 'Data' },
]

const footLink =
  'inline-flex min-h-11 items-center text-cream-soft underline-offset-4 hover:text-cream hover:underline'

function SiteHeader() {
  return (
    <header className="relative z-10">
      <div className="shell flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-4 pt-[calc(1.125rem+env(safe-area-inset-top,0px))]">
        <Link to="/" className="mark" aria-label="Cooker, the front page">
          <span>Cooker</span>
        </Link>
        <nav
          aria-label="Main"
          className="flex flex-wrap items-center gap-x-[clamp(1rem,2.2vw,2rem)] gap-y-1 text-small font-semibold"
        >
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className="nav-link">
              {item.label}
            </NavLink>
          ))}
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="nav-link"
          >
            API
          </a>
          <NavLink to="/finder" className="btn btn-quiet ml-2 min-h-11 px-4 text-[0.875rem]">
            Open the Finder
          </NavLink>
        </nav>
      </div>
    </header>
  )
}

function SiteFooter() {
  return (
    <footer className="border-t hairline bg-wall-deep/80 pb-[calc(3rem+env(safe-area-inset-bottom,0px))] pt-16 md:pt-24">
      <div className="shell">
        <p className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
          <span className="h-poster text-[clamp(3.5rem,2rem+7vw,9rem)] text-cream">
            Kitchen closed.
          </span>
          <span className="font-serif text-title font-semibold tabular-nums text-heat [text-shadow:0_0_18px_rgb(255_122_31/0.45)]">
            23:58
          </span>
        </p>

        <div className="mt-14 grid gap-10 text-small sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="sm:col-span-2 lg:col-span-5">
            <Link to="/" className="mark" aria-label="Cooker, the front page">
              <span>Cooker</span>
            </Link>
            <p className="mt-4 text-cream-soft">Cook from what you have.</p>
            <p className="mt-1 text-cream-soft">No account. No tracking.</p>
          </div>

          <div className="lg:col-span-3">
            <h2 className="font-semibold text-heat">Browse</h2>
            <ul className="mt-2">
              <li>
                <Link to="/finder" className={footLink}>
                  The Finder
                </Link>
              </li>
              <li>
                <Link to="/recipes" className={footLink}>
                  All recipes
                </Link>
              </li>
              <li>
                <Link to="/" className={footLink}>
                  The front page
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4">
            <h2 className="font-semibold text-heat">Credits</h2>
            <ul className="mt-2">
              <li>
                <Link to="/data" className={footLink}>
                  Data and licences
                </Link>
              </li>
              <li>
                <a
                  href="/api/docs"
                  target="_blank"
                  rel="noreferrer"
                  className={footLink}
                >
                  API reference
                </a>
              </li>
              <li>
                <a
                  href="/api/openapi.json"
                  target="_blank"
                  rel="noreferrer"
                  className={footLink}
                >
                  OpenAPI schema
                </a>
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-14 text-small">
          <a href="#top" className={footLink}>
            Back to top
          </a>
        </p>
      </div>
    </footer>
  )
}

function RouteMain({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    // Move focus with the page so keyboard and screen-reader users land on the new content.
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <main
      key={pathname}
      id="main"
      ref={mainRef}
      tabIndex={-1}
      className="page-in flex-1 outline-none"
    >
      {children ?? <Outlet />}
    </main>
  )
}

export default function SiteLayout({ children }: { children?: ReactNode }) {
  return (
    <div id="top" className="kitchen">
    <div className="wall lamplit flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:px-4 focus:py-3 focus:text-small focus:font-semibold focus:text-print"
      >
        Skip to content
      </a>
      <SiteHeader />
      <RouteMain>{children}</RouteMain>
      <SiteFooter />
    </div>
    </div>
  )
}
