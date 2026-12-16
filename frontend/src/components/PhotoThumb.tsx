import { photoCaption, type Photo } from '../lib/photo'

// A small square on a recipe line; nothing at all when there is no photo.
export default function PhotoThumb({ photo }: { photo?: Photo | null }) {
  if (!photo) return null
  return (
    <span className="relative block size-14 shrink-0 overflow-hidden bg-print/8 @3xl:size-16">
      <img
        src={photo.url}
        alt=""
        title={photoCaption(photo)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="size-full object-cover"
      />
    </span>
  )
}
