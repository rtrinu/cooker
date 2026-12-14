import type { ReactNode } from 'react'
import { Button } from './Button'

// Blank tickets while the printer works.
export function LoadingRows({
  label = 'Loading',
  rows = 5,
}: {
  label?: string
  rows?: number
}) {
  return (
    <div role="status" aria-live="polite" className="py-3">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="paper torn max-w-4xl px-6 pt-6 md:px-8">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="skeleton flex items-center gap-6 border-b-2 print-rule border-dashed py-5 last:border-b-0"
            style={{ animationDelay: `${index * 90}ms` }}
          >
            <span className="h-6 w-2/3 bg-print/10" />
            <span className="ml-auto h-4 w-16 bg-print/10" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="paper torn max-w-2xl px-6 pt-7 md:px-9 md:pt-9">
      <p className="h-title">That request failed.</p>
      <p className="mt-4 max-w-xl font-print text-small text-print-soft">
        {message}
      </p>
      {onRetry && (
        <Button className="mt-6" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  children,
  title = 'Nothing here yet.',
}: {
  children: ReactNode
  title?: string
}) {
  return (
    <div className="max-w-2xl border-2 border-dashed border-cream/45 px-6 py-8 md:px-9">
      <p className="h-title text-cream">{title}</p>
      <p className="mt-3 max-w-xl text-body text-cream-soft">{children}</p>
    </div>
  )
}
