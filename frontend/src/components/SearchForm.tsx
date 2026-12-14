import { useId, useState, type FormEvent } from 'react'
import { Button, type ButtonStatus } from './Button'

type SearchFormProps = {
  initialValue?: string
  onSubmit: (value: string) => void
  label: string
  placeholder: string
  buttonLabel?: string
  status?: ButtonStatus
}

export default function SearchForm({
  initialValue = '',
  onSubmit,
  label,
  placeholder,
  buttonLabel = 'Search',
  status,
}: SearchFormProps) {
  const id = useId()
  const [value, setValue] = useState(initialValue)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit(value.trim())
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="w-full">
      <label htmlFor={id} className="pad-label">
        {label}
      </label>
      <div className="mt-2 flex gap-2">
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className="pad-field min-w-0 flex-1 text-body"
      />
      <Button type="submit" tone="quiet" status={status} className="min-h-[3.25rem]">
        {buttonLabel}
      </Button>
      </div>
    </form>
  )
}
