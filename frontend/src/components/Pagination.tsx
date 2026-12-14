type PaginationProps = {
  page: number
  count: number
  pageSize: number
  onPageChange: (page: number) => void
}

function pageWindow(page: number, totalPages: number): number[] {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4))
  const end = Math.min(totalPages, start + 4)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20">
      <path
        d={back ? 'M12.5 4 6.5 10l6 6' : 'm7.5 4 6 6-6 6'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const stepButton =
  'btn btn-quiet min-h-11 gap-1.5 px-4 text-[0.875rem] disabled:opacity-40'

export default function Pagination({
  page,
  count,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(count / pageSize))
  if (totalPages <= 1) {
    return null
  }

  const pages = pageWindow(page, totalPages)

  return (
    <nav
      aria-label="Pagination"
      className="mt-14 flex flex-wrap items-center gap-2"
    >
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
        className={stepButton}
      >
        <Chevron back />
        Previous
      </button>
      {pages.map((number) => (
        <button
          key={number}
          type="button"
          onClick={() => onPageChange(number)}
          aria-current={number === page ? 'page' : undefined}
          aria-label={`Page ${number}`}
          className={`min-h-11 min-w-11 px-3 font-print text-small font-bold tabular-nums transition-colors ${
            number === page
              ? 'bg-paper text-print shadow-[0_8px_12px_-8px_rgb(0_0_0/0.7)]'
              : 'text-cream hover:bg-cream/12'
          }`}
        >
          {String(number).padStart(2, '0')}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        className={stepButton}
      >
        Next
        <Chevron />
      </button>
      <span className="meta-chip ml-auto">
        Page {page} of {totalPages}
      </span>
    </nav>
  )
}
