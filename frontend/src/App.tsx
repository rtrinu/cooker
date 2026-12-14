import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import SiteLayout from './components/SiteLayout'
import { usePageTitle } from './lib/usePageTitle'
import DataPage from './pages/DataPage'
import FinderPage from './pages/FinderPage'
import RecipeDetailPage from './pages/RecipeDetailPage'
import RecipesPage from './pages/RecipesPage'

// The front page is the kitchen pass: its own header, footer and WebGL wall,
// loaded on its own so the other pages don't carry its fonts and shader.
const HomePage = lazy(() => import('./pages/HomePage'))

const elsewhere = [
  { to: '/finder', label: 'The finder' },
  { to: '/recipes', label: 'All recipes' },
  { to: '/data', label: 'Data & licences' },
  { to: '/', label: 'The front page' },
]

function NotFoundPage() {
  usePageTitle('Page not found')

  return (
    <section className="section">
      <div className="shell grid gap-14 lg:grid-cols-12 lg:items-center lg:gap-10">
        <div className="lg:col-span-6">
          <div
            aria-hidden="true"
            className="paper torn clip max-w-sm -rotate-2 px-7 pt-9 font-print"
          >
            <p className="dots flex justify-between border-b-2 border-dashed border-print pb-2.5 text-[0.9375rem]">
              <span>No 404</span>
              <span>Void</span>
            </p>
            <p className="mt-4 font-serif text-[clamp(5rem,3rem+8vw,9rem)] font-semibold leading-none tracking-[-0.03em]">
              404
            </p>
            <span className="stamp mt-4 rotate-[-8deg] border-[4px] text-stamp">
              Not on the rail
            </span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <h1 className="hero-rise h-head text-cream">This page isn’t here.</h1>
          <p className="mt-6 max-w-[40ch] text-lead text-cream">
            The recipes are still where you left them. Start from the finder
            or browse every recipe.
          </p>
          <ul className="mt-8 border-t-2 border-dashed border-cream/25">
            {elsewhere.map((item) => (
              <li key={item.to} className="border-b-2 border-dashed border-cream/25">
                <Link
                  to={item.to}
                  className="group flex min-h-14 items-baseline justify-between gap-4 py-3 h-title text-cream transition-colors hover:text-heat focus-visible:text-heat"
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className="font-sans text-lead transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export default function App() {
  return (
    <Routes>
      <Route
        index
        element={
          <Suspense fallback={<div className="min-h-screen bg-wall-deep" />}>
            <HomePage />
          </Suspense>
        }
      />
      <Route element={<SiteLayout />}>
        <Route path="finder" element={<FinderPage />} />
        <Route path="recipes" element={<RecipesPage />} />
        <Route path="recipes/:slug" element={<RecipeDetailPage />} />
        <Route path="data" element={<DataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
