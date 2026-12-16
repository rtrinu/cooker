import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { splitPantry } from '../lib/pantry'
import { usePantrySuggestions } from '../lib/usePantrySuggestions'
import { Button, type ButtonStatus } from './Button'
import GhostInput from './GhostInput'
import IngredientPicker from './IngredientPicker'

type PantryFormProps = {
  initialValue?: string
  onSubmit: (value: string) => void
  compact?: boolean
  // Extra actions shown beside Browse ingredients.
  actions?: ReactNode
  id?: string
  status?: ButtonStatus
}

export default function PantryForm({
  initialValue = '',
  onSubmit,
  compact = false,
  actions,
  id = 'pantry',
  ...submitButton
}: PantryFormProps) {
  const [value, setValue] = useState(initialValue)
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickerId = useId()
  const pickerButtonRef = useRef<HTMLButtonElement>(null)

  const terms = splitPantry(value)
  const uniqueTerms = [
    ...new Map(terms.map((term) => [term.toLowerCase(), term])).values(),
  ]
  const chosen = new Set(terms.map((item) => item.toLowerCase()))
  const { names: suggestions, ghost } = usePantrySuggestions(value, chosen)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit(value.trim())
  }

  function addIngredient(name: string) {
    if (chosen.has(name.toLowerCase())) {
      return
    }
    // Suggestions describe the word being typed, so replace the last
    // comma-separated term instead of appending a second one.
    const parts = value
      .split(',')
      .slice(0, -1)
      .map((part) => part.trim())
      .filter(Boolean)
    setValue([...parts, name].join(', '))
  }

  function toggleIngredient(name: string) {
    const key = name.toLowerCase()
    if (chosen.has(key)) {
      setValue(
        terms
          .filter((term) => term.toLowerCase() !== key)
          .join(', '),
      )
      return
    }
    setValue([...terms, name].join(', '))
  }

  const selectedList = uniqueTerms.length > 0 && (
    <div className="mt-6">
      <p className="text-small font-semibold">
        In your kitchen
        <span className="ml-3 font-medium text-cream-soft">
          {uniqueTerms.length} {uniqueTerms.length === 1 ? 'label' : 'labels'}
        </span>
      </p>
      <ul className="mt-3 flex max-w-3xl flex-wrap gap-x-2 gap-y-2.5" aria-label="Your ingredients">
        {uniqueTerms.map((term) => (
          <li key={term}>
            <button
              type="button"
              onClick={() => toggleIngredient(term)}
              className="tape group"
            >
              {term}
              <svg
                aria-hidden="true"
                width="12"
                height="12"
                viewBox="0 0 12 12"
                className="opacity-45 transition-opacity group-hover:opacity-90"
              >
                <path
                  d="M2.5 2.5l7 7M9.5 2.5l-7 7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="sr-only">Remove</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  function closePicker() {
    setPickerOpen(false)
    pickerButtonRef.current?.focus()
  }

  const pickerToggle = (
    <button
      ref={pickerButtonRef}
      type="button"
      onClick={() => setPickerOpen((current) => !current)}
      aria-expanded={pickerOpen}
      aria-controls={pickerId}
      className="btn btn-cream"
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
        <path
          d={pickerOpen ? 'M3 8h10' : 'M2 3.5h12M2 8h12M2 12.5h12'}
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      {pickerOpen ? 'Close the ingredient list' : 'Browse ingredients'}
    </button>
  )

  const suggestionList = suggestions.length > 0 && (
    <div className="mt-6 max-w-3xl">
      <p className="text-small font-semibold">More labels</p>
      <ul className="mt-3 flex flex-wrap gap-x-2 gap-y-2.5" aria-label="Ingredient suggestions">
        {suggestions.map((name) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => addIngredient(name)}
              className="tape tape-faded"
            >
              + {name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  const picker = pickerOpen && (
    <div id={pickerId}>
      <IngredientPicker
        selected={chosen}
        onToggle={toggleIngredient}
        onClear={() => setValue('')}
        onClose={closePicker}
      />
    </div>
  )

  return (
    <form onSubmit={handleSubmit} className={compact ? 'mt-0' : 'mt-9'}>
      <label htmlFor={id} className="text-small font-semibold">
        Ingredients you already have
      </label>
      <div className="mt-3 flex max-w-3xl flex-col gap-4 sm:flex-row sm:items-center">
        <div className="tape-field min-w-0 flex-1">
          <GhostInput
            id={id}
            type="text"
            value={value}
            onValueChange={setValue}
            ghost={ghost}
            onAccept={addIngredient}
            wrapperClassName="flex min-w-0 flex-1"
            ghostClassName="px-5 pr-14 pt-1 font-hand text-[1.625rem] text-tape-ink/40"
            onClear={() => setValue('')}
            placeholder="eggs, flour, butter"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={`${id}-hint`}
            className="min-h-[58px] w-full min-w-0 bg-transparent px-5 pr-14 pt-1 font-hand text-[1.625rem] leading-none text-tape-ink outline-none"
          />
        </div>
        <Button type="submit" big status={submitButton.status}>
          Find recipes
          <span aria-hidden="true">→</span>
        </Button>
      </div>
      <p id={`${id}-hint`} className="mt-3 text-small text-cream-soft">
        Separate ingredients with commas, or pick them from Browse ingredients.
        Partial matches count.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        {pickerToggle}
        {actions}
      </div>
      {picker}
      {/* Below the picker, so picking from it never pushes it under the
          pointer: the labels and suggestions it adds appear underneath. */}
      {selectedList}
      {suggestionList}
    </form>
  )
}
