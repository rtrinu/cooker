import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { splitPantry } from '../../lib/pantry'

// The pantry a landing version is building: typed into PantryForm or tapped
// in from staples. Tapping remounts the form with the new text (`seed`).
export function usePantryDraft() {
  const navigate = useNavigate()
  const [pantry, setPantry] = useState('')
  const [seed, setSeed] = useState({ key: 0, value: '' })
  const terms = splitPantry(pantry)
  const chosen = new Set(terms.map((term) => term.toLowerCase()))

  function toggle(name: string) {
    const key = name.toLowerCase()
    const next = chosen.has(key)
      ? terms.filter((term) => term.toLowerCase() !== key)
      : [...terms, name]
    // Ends ready for the next ingredient, so no suggestions hang off the
    // last tapped one.
    const value = next.length > 0 ? `${next.join(', ')}, ` : ''
    setPantry(value)
    setSeed((current) => ({ key: current.key + 1, value }))
  }

  function submit(value: string) {
    navigate(
      value ? `/finder?ingredients=${encodeURIComponent(value)}` : '/finder',
      { state: { scrollToResults: true } },
    )
  }

  return {
    pantry,
    setPantry,
    seed,
    toggle,
    has: (name: string) => chosen.has(name.toLowerCase()),
    submit,
  }
}
