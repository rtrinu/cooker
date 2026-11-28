import {
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react'
import type { Ghost } from '../lib/pantry'

type GhostInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
> & {
  value: string
  onValueChange: (value: string) => void
  ghost: Ghost | null
  onAccept: (name: string) => void
  // Padding, font and faded colour matching the input, so the preview lines
  // up with the typed text.
  ghostClassName: string
  wrapperClassName?: string
}

function ghostText(ghost: Ghost) {
  return ghost.kind === 'continue' ? ghost.rest : ` → ${ghost.name}`
}

// A text input that previews a completion after the typed text. Tab, or →
// at the end of the text, accepts it; Escape hides it until the text changes.
// Keys keep their usual behaviour whenever no preview shows.
export default function GhostInput({
  value,
  onValueChange,
  ghost,
  onAccept,
  ghostClassName,
  wrapperClassName = '',
  onFocus,
  onBlur,
  ...props
}: GhostInputProps) {
  const [focused, setFocused] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const [dismissedAt, setDismissedAt] = useState<string | null>(null)
  const shown =
    focused && !overflowing && dismissedAt !== value ? ghost : null

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    setOverflowing(input.scrollWidth > input.clientWidth)
    onValueChange(input.value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!shown) {
      return
    }
    const atEnd = event.currentTarget.selectionStart === value.length
    const accepts =
      (event.key === 'Tab' && !event.shiftKey) ||
      (event.key === 'ArrowRight' && atEnd)
    if (accepts) {
      event.preventDefault()
      onAccept(shown.name)
    } else if (event.key === 'Escape') {
      setDismissedAt(value)
    }
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...props}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          setFocused(true)
          onFocus?.(event)
        }}
        onBlur={(event) => {
          setFocused(false)
          onBlur?.(event)
        }}
      />
      {shown && (
        <div
          aria-hidden="true"
          data-ghost={shown.kind}
          className={`pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre ${ghostClassName}`}
        >
          <span className="invisible">{value}</span>
          <span>{ghostText(shown)}</span>
        </div>
      )}
    </div>
  )
}
