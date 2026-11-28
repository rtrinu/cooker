import {
  useEffect,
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
  hero?: boolean
  support?: ReactNode
  id?: string
  status?: ButtonStatus
  // Reports every edit, for pages that react to the pantry as it is typed.
  onValueChange?: (value: string) => void
  // Just the input: no chip row, Find recipes or Browse ingredients, for
  // pages that show the chosen ingredients and results themselves. Enter
  // still submits.
  minimal?: boolean
}

// The Browse ingredients toggle and the picker it opens; closing the picker
// returns focus to the toggle.
function BrowseIngredients({
  selected,
  onToggle,
  onClear,
}: {
  selected: Set<string>
  onToggle: (name: string) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  const pickerId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls={pickerId}
          className="inline-flex min-h-11 items-center gap-2 bg-ink px-4 text-small font-semibold text-heat transition-[background-color,color,box-shadow] hover:bg-field hover:text-ink hover:shadow-[inset_0_0_0_2px_var(--color-ink)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink"
        >
          <span aria-hidden="true" className="text-body leading-none">
            {open ? '−' : '+'}
          </span>
          Browse ingredients
        </button>
      </div>
      {open && (
        <div id={pickerId}>
          <IngredientPicker
            selected={selected}
            onToggle={onToggle}
            onClear={onClear}
            onClose={() => {
              setOpen(false)
              toggleRef.current?.focus()
            }}
          />
        </div>
      )}
    </>
  )
}

export default function PantryForm({
  initialValue = '',
  onSubmit,
  compact = false,
  hero = false,
  support,
  id = 'pantry',
  ...optional
}: PantryFormProps) {
  const [value, setValue] = useState(initialValue)
  const { onValueChange } = optional
  useEffect(() => {
    onValueChange?.(value)
  }, [value, onValueChange])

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
      setValue(terms.filter((term) => term.toLowerCase() !== key).join(', '))
      return
    }
    setValue([...terms, name].join(', '))
  }

  const actions = !optional.minimal
  const selectedList = actions && uniqueTerms.length > 0 && (
    <ul
      className="mt-4 flex max-w-3xl flex-wrap gap-2"
      aria-label="Your ingredients"
    >
      {uniqueTerms.map((term) => (
        <li key={term}>
          <button
            type="button"
            onClick={() => toggleIngredient(term)}
            className="group inline-flex min-h-11 items-center gap-2 bg-ink px-3 py-1 text-small font-semibold text-heat transition-[background-color,color,box-shadow] hover:bg-field hover:text-ink hover:shadow-[inset_0_0_0_2px_var(--color-ink)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink"
          >
            {term}
            <span aria-hidden="true" className="text-body leading-none">
              ×
            </span>
            <span className="sr-only">Remove</span>
          </button>
        </li>
      ))}
    </ul>
  )

  const submit = actions && (
    <Button type="submit" tone="ink" status={optional.status}>
      Find recipes
    </Button>
  )

  const suggestionList = suggestions.length > 0 && (
    <div className="mt-4 max-w-3xl">
      <p className="text-small text-ink/80">Add an ingredient</p>
      <ul
        className="mt-2 flex flex-wrap gap-2"
        aria-label="Ingredient suggestions"
      >
        {suggestions.map((name) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => addIngredient(name)}
              className="min-h-11 bg-ink px-3 py-2 text-small font-semibold text-heat transition-[background-color,color,box-shadow] hover:bg-field hover:text-ink hover:shadow-[inset_0_0_0_2px_var(--color-ink)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink"
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  const browse = actions && (
    <BrowseIngredients
      selected={chosen}
      onToggle={toggleIngredient}
      onClear={() => setValue('')}
    />
  )

  if (hero) {
    return (
      <form onSubmit={handleSubmit} className="mt-10 md:mt-14">
        <h1 className="font-display text-poster">
          Cook from<span className="sr-only"> what you have</span>
        </h1>
        <div className="mt-3 bg-ink px-3 py-1 focus-within:outline-3 focus-within:outline-offset-[-3px] focus-within:outline-heat md:px-5">
          <label htmlFor={id} className="sr-only">
            Ingredients you already have
          </label>
          <GhostInput
            id={id}
            type="text"
            value={value}
            onValueChange={setValue}
            ghost={ghost}
            onAccept={addIngredient}
            ghostClassName="py-1 pr-14 font-display text-poster text-heat/50"
            onClear={() => setValue('')}
            placeholder="what you have"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={`${id}-hint`}
            className="w-full bg-transparent py-1 font-display text-poster text-heat outline-none placeholder:text-heat/80"
          />
        </div>

        {support && <div className="mt-5 max-w-2xl">{support}</div>}

        {selectedList}

        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-4">
          {submit}
          <p id={`${id}-hint`} className="text-small text-ink/80">
            Separate ingredients with commas. Partial matches count.
          </p>
        </div>

        {browse}
        {suggestionList}
      </form>
    )
  }

  return (
    <form onSubmit={handleSubmit} className={compact ? 'mt-6' : 'mt-9'}>
      <label htmlFor={id} className="sr-only">
        Ingredients you already have
      </label>
      <div className="flex max-w-3xl flex-col gap-2 sm:flex-row">
        <GhostInput
          id={id}
          type="text"
          value={value}
          onValueChange={setValue}
          ghost={ghost}
          onAccept={addIngredient}
          wrapperClassName="flex min-w-0 flex-1"
          ghostClassName="px-5 pr-14 text-body text-heat/50"
          onClear={() => setValue('')}
          placeholder="eggs, flour, butter"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={`${id}-hint`}
          className="min-h-14 w-full min-w-0 bg-ink px-5 text-body text-heat outline-none placeholder:text-heat/80 focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-heat"
        />
        {submit}
      </div>
      <p id={`${id}-hint`} className="mt-2 text-small text-ink/80">
        Separate ingredients with commas. Partial matches count.
      </p>

      {selectedList}
      {browse}
      {suggestionList}
    </form>
  )
}
