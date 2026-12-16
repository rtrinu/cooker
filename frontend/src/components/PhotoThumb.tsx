import { photoCaption, type Photo } from '../lib/photo'

// A small square on a recipe line. Lines without a photo keep an empty
// square so every line stays in step.
export default function PhotoThumb({ photo }: { photo?: Photo | null }) {
  return (
    <span className="relative hidden size-16 shrink-0 overflow-hidden bg-print/8 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-print)_14%,transparent)] md:block">
      {photo && (
        <img
          src={photo.url}
          alt=""
          title={photoCaption(photo)}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
      )}
    </span>
  )
}
