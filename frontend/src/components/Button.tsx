import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

// heat: the orange slab with a torn print edge, one per view.
// quiet: an outline, for every other action beside it.
export type ButtonTone = 'heat' | 'quiet'

export type ButtonStatus = 'idle' | 'loading' | 'success'

function classes(tone: ButtonTone, big: boolean, className: string) {
  return ['btn', tone === 'quiet' ? 'btn-quiet' : '', big ? 'btn-big' : '', className]
    .filter(Boolean)
    .join(' ')
}

const statusIcons: Record<ButtonStatus, ReactNode> = {
  idle: null,
  loading: (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    />
  ),
  success: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="shrink-0">
      <path
        d="M3 8.5 6.5 12 13 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
}

export function Button({
  tone = 'heat',
  big = false,
  className = '',
  type = 'button',
  status = 'idle',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone
  big?: boolean
  status?: ButtonStatus
}) {
  return (
    <button
      type={type}
      className={classes(tone, big, className)}
      data-status={status}
      aria-busy={status === 'loading' || undefined}
      {...props}
    >
      {statusIcons[status]}
      {children}
    </button>
  )
}

export function ButtonLink({
  to,
  tone = 'heat',
  big = false,
  className = '',
  children,
}: {
  to: string
  tone?: ButtonTone
  big?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Link to={to} className={classes(tone, big, className)}>
      {children}
    </Link>
  )
}
