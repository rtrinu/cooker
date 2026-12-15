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

// The recipe page's shape while it loads: title, then the ingredient card.
export function RecipeSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading recipe</span>
      <div aria-hidden="true" className="skeleton">
        <span className="block h-4 w-40 bg-cream/15" />
        <span className="mt-6 block h-12 w-[min(36rem,90%)] bg-cream/20 md:h-16" />
        <span className="mt-3 block h-12 w-[min(22rem,60%)] bg-cream/20 md:h-16" />
        <span className="mt-8 block h-5 w-[min(30rem,80%)] bg-cream/10" />
        <div className="paper torn mt-10 max-w-3xl px-6 pt-6 md:px-8">
          <span className="block h-4 w-28 bg-print/10" />
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-6 border-b-2 print-rule border-dashed py-4 last:border-b-0"
            >
              <span className="h-4 w-16 bg-print/10" />
              <span className="h-4 bg-print/10" style={{ width: `${40 + ((index * 17) % 35)}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// Blank labels while the ingredient list loads.
export function LabelSkeleton({ count = 18 }: { count?: number }) {
  return (
    <ul aria-hidden="true" className="skeleton mt-3 flex flex-wrap gap-x-2 gap-y-2.5 py-1">
      {Array.from({ length: count }, (_, index) => (
        <li
          key={index}
          className="h-9 bg-print/10"
          style={{ width: `${4.5 + ((index * 7) % 6)}rem` }}
        />
      ))}
    </ul>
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
