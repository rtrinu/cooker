import { nameParts } from '../lib/recipeName'

/** A recipe name with its quoted nickname or pun in italics. */
export default function RecipeName({ name }: { name: string }) {
  return (
    <>
      {nameParts(name).map((part, i) =>
        part.em ? <em key={i}>{part.text}</em> : <span key={i}>{part.text}</span>,
      )}
    </>
  )
}
