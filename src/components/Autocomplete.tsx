import { useEffect, useState } from 'react'

interface BaseProps {
  id: string
  label: string
  placeholder?: string
  /** Returns suggestions for the current query (seeds + existing DB values). */
  loadSuggestions: (query: string) => Promise<string[]>
}

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

function SuggestionList({
  suggestions,
  onPick,
}: {
  suggestions: string[]
  onPick: (value: string) => void
}) {
  if (suggestions.length === 0) return null
  return (
    <div className="absolute z-50 left-0 right-0 top-full mt-1 max-h-48 overflow-y-auto bg-white border border-neutral-200 rounded-lg shadow-lg py-1">
      {suggestions.map((item) => (
        <button
          key={item}
          type="button"
          // mousedown fires before the input's blur, so the pick isn't lost
          onMouseDown={(e) => {
            e.preventDefault()
            onPick(item)
          }}
          className="w-full text-left px-3 py-1.5 text-sm hover:bg-neutral-100"
        >
          {item}
        </button>
      ))}
    </div>
  )
}

function useSuggestions(query: string, load: (q: string) => Promise<string[]>, enabled: boolean) {
  const [suggestions, setSuggestions] = useState<string[]>([])
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void load(query).then((items) => {
      if (!cancelled) setSuggestions(items)
    })
    return () => {
      cancelled = true
    }
  }, [query, load, enabled])
  return suggestions
}

/** Single-value autocomplete: curated seeds + values already in the local DB, free text allowed. */
export function Autocomplete({
  id,
  label,
  placeholder,
  loadSuggestions,
  value,
  onChange,
}: BaseProps & { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const suggestions = useSuggestions(value, loadSuggestions, open)
  // Hide the list when the only suggestion is exactly what's typed.
  const shown =
    suggestions.length === 1 && suggestions[0].toLowerCase() === value.trim().toLowerCase()
      ? []
      : suggestions

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-sm text-neutral-600 mb-1">
        {label}
      </label>
      <input
        id={id}
        name={id}
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        className={INPUT_CLASS}
      />
      {open && (
        <SuggestionList
          suggestions={shown}
          onPick={(item) => {
            onChange(item)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

/** Multi-value autocomplete: picked values become removable chips; Enter adds free text. */
export function ChipAutocomplete({
  id,
  label,
  placeholder,
  loadSuggestions,
  values,
  onChange,
  normalise,
}: BaseProps & {
  values: string[]
  onChange: (values: string[]) => void
  /** Applied to free-text entries before they're stored (e.g. title-case). */
  normalise: (value: string) => string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const suggestions = useSuggestions(query, loadSuggestions, open)
  const chosen = new Set(values.map((v) => v.toLowerCase()))
  const shown = suggestions.filter((s) => !chosen.has(s.toLowerCase()))

  function add(raw: string) {
    const value = normalise(raw)
    if (!value || chosen.has(value.toLowerCase())) {
      setQuery('')
      return
    }
    onChange([...values, value])
    setQuery('')
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-sm text-neutral-600 mb-1">
        {label}
      </label>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {values.map((v) => (
            <span
              key={v}
              className="inline-flex items-center gap-1 text-xs bg-neutral-900 text-white rounded-full pl-2.5 pr-1.5 py-1"
            >
              {v}
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="px-1 leading-none"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        id={id}
        name={id}
        value={query}
        autoComplete="off"
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (query.trim()) add(query)
          }
        }}
        className={INPUT_CLASS}
      />
      {open && <SuggestionList suggestions={shown} onPick={add} />}
    </div>
  )
}
