import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Crumb = { to: string; label: string }

export function Breadcrumb({
  trail = [],
  current,
}: {
  trail?: Crumb[]
  current: string
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-x-2 whitespace-nowrap text-small text-cream-soft"
    >
      {[{ to: '/', label: 'Home' }, ...trail].map((crumb) => (
        <span key={crumb.to} className="contents">
          <Link
            to={crumb.to}
            className="inline-flex min-h-11 items-center font-semibold text-cream underline decoration-2 underline-offset-4 hover:decoration-heat"
          >
            {crumb.label}
          </Link>
          <span aria-hidden="true">/</span>
        </span>
      ))}
      <span className="min-w-0 truncate">{current}</span>
    </nav>
  )
}

type PageHeroProps = {
  crumb: string
  title: string
  intro?: ReactNode
  // Beside the title, on its baseline: a count, say.
  aside?: ReactNode
  children?: ReactNode
}

export default function PageHero({
  crumb,
  title,
  intro,
  aside,
  children,
}: PageHeroProps) {
  return (
    <>
      <Breadcrumb current={crumb} />

      <header className="mt-4">
        <div className="flex flex-wrap items-end gap-x-[clamp(1.25rem,3vw,2.5rem)] gap-y-2">
          <h1 className="hero-rise h-poster max-w-[14ch] text-cream">{title}</h1>
          {aside}
        </div>
        {intro && <p className="mt-6 max-w-[34ch] text-lead text-cream">{intro}</p>}
        {children}
      </header>
    </>
  )
}
