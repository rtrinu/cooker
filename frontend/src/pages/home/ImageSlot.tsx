// A marked frame where a feature image goes. Swap it for an <img> with the
// same aspect ratio when the art exists.
export default function ImageSlot({
  name,
  ratio = 'aspect-[4/3]',
}: {
  name: string
  ratio?: string
}) {
  return (
    <div
      data-image-slot={name}
      className={`${ratio} grid place-items-center border border-dashed border-current/30 bg-current/[0.04]`}
    >
      <span className="text-small opacity-60">Image · {name}</span>
    </div>
  )
}
