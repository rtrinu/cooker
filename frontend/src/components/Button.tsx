import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

export type ButtonTone = 'ink' | 'heat'

export type ButtonStatus = 'idle' | 'loading' | 'success'

const base =
  'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 px-6 py-3 text-small font-semibold leading-none transition-[background-color,color,box-shadow] duration-150 disabled:cursor-not-allowed disabled:opacity-40'

const tones: Record<ButtonTone, string> = {
  // Keeps its edge on every surface: the inset ring stops the fill vanishing on white.
  ink: 'bg-ink text-heat hover:bg-field hover:text-ink hover:shadow-[inset_0_0_0_2px_var(--color-ink)]',
  heat: 'bg-heat text-ink hover:bg-field hover:text-ink',
}

function classes(tone: ButtonTone, className: string) {
  return `${base} ${tones[tone]} ${className}`
}

const statusIcons: Record<ButtonStatus, ReactNode> = {
  idle: null,
  loading: (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    />
  ),
  success: <span aria-hidden="true">✓</span>,
}

export function Button({
  tone = 'ink',
  className = '',
  type = 'button',
  status = 'idle',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone
  status?: ButtonStatus
}) {
  return (
    <button
      type={type}
      className={classes(tone, className)}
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
  tone = 'ink',
  className = '',
  children,
}: {
  to: string
  tone?: ButtonTone
  className?: string
  children: ReactNode
}) {
  return (
    <Link to={to} className={classes(tone, className)}>
      {children}
    </Link>
  )
}
