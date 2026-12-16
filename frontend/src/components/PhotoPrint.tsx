import { photoCaption, type Photo } from '../lib/photo'

// A print pinned beside the recipe's title, with its caption and credit.
// Example photos say so on the picture and in the caption.
export default function PhotoPrint({
  photo,
  name,
}: {
  photo: Photo
  name: string
}) {
  const example = photo.kind !== 'recipe'
  return (
    <figure className="paper w-full max-w-[22rem] rotate-[1.2deg] p-3 pb-4 md:p-4">
      <div className="relative aspect-[4/3] overflow-hidden bg-print/8">
        <img
          src={photo.url}
          alt={example ? `Example of ${photo.subject}` : name}
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
        {example && (
          <span className="absolute left-2 top-2 bg-print px-2 py-1 font-print text-[0.6875rem] font-bold uppercase tracking-wide text-paper">
            Example
          </span>
        )}
      </div>
      <figcaption className="mt-3 font-print text-[0.75rem] leading-snug text-print-soft">
        <span className="block text-print">{photoCaption(photo)}</span>
        <span className="mt-1 block">
          {photo.credit && <>Photo: {photo.credit}</>}
          {photo.credit && photo.license && ' · '}
          {photo.page_url ? (
            <a
              href={photo.page_url}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-dotted underline-offset-2 hover:text-print"
            >
              {photo.license || 'Source'}
            </a>
          ) : (
            photo.license
          )}
        </span>
      </figcaption>
    </figure>
  )
}
