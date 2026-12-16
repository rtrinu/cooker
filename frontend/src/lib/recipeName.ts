// A recipe name split into plain text and the nickname or pun its source
// card put in quotation marks. The quotes left in a name after the import's
// clean-up (backend recipes/titles.py) are the ones that matter: "Spa"ctacular
// Frozen Grapes, "Grate" Apple Crisp, "Fish" and Chips. Pages show those
// parts in italics instead of quotes. The 'n' of mac 'n' cheese is not a
// quotation.
export type NamePart = { text: string; em: boolean }

const QUOTED = /["“”]([^"“”]+)["“”]|(?<![\w])['‘]([^'‘’]*?[^\s'‘’])['’](?![\w])/g

export function nameParts(name: string): NamePart[] {
  const parts: NamePart[] = []
  let last = 0
  for (const match of name.matchAll(QUOTED)) {
    const inner = match[1] ?? match[2]
    const start = match.index ?? 0
    if (match[2] !== undefined && inner.toLowerCase() === 'n') continue
    if (start > last) parts.push({ text: name.slice(last, start), em: false })
    parts.push({ text: inner, em: true })
    last = start + match[0].length
  }
  if (last < name.length) parts.push({ text: name.slice(last), em: false })
  return parts
}

/** The name as plain text, without the quotation marks. */
export function plainName(name: string): string {
  return nameParts(name).map((part) => part.text).join('')
}
