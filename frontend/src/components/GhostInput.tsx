import {
  useEffect,
  useRef,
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
// at the end of the text, accepts it; Escape hides it. The preview only
// covers text typed in this focus (never a prefilled or just-accepted term),
// and only while it fits; keys keep their usual behaviour otherwise.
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
  const [typed, setTyped] = useState<string | null>(null)
  const [overflowing, setOverflowing] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLSpanElement>(null)
  const candidate = focused && typed === value ? ghost : null
  const shown = overflowing ? null : candidate

  // The overlay clips what does not fit; a clipped preview must not take Tab.
  // Watching both boxes covers typing, accepting and window resizes.
  useEffect(() => {
    const overlay = overlayRef.current
    const content = contentRef.current
    if (!overlay || !content) {
      return
    }
    const observer = new ResizeObserver(() =>
      setOverflowing(overlay.scrollWidth > overlay.clientWidth),
    )
    observer.observe(overlay)
    observer.observe(content)
    return () => observer.disconnect()
  }, [])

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
      setTyped(null)
      onAccept(shown.name)
    } else if (event.key === 'Escape') {
      setTyped(null)
    }
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...props}
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          setTyped(event.currentTarget.value)
          onValueChange(event.currentTarget.value)
        }}
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          setFocused(true)
          setTyped(null)
          onFocus?.(event)
        }}
        onBlur={(event) => {
          setFocused(false)
          onBlur?.(event)
        }}
      />
      <div
        ref={overlayRef}
        aria-hidden="true"
        data-ghost={shown?.kind}
        className={`pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre ${
          shown ? '' : 'invisible'
        } ${ghostClassName}`}
      >
        <span ref={contentRef} className="inline-block">
          <span className="invisible">{value}</span>
          {candidate && <span>{ghostText(candidate)}</span>}
        </span>
      </div>
    </div>
  )
}
