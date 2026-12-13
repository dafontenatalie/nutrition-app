interface Props<T extends string> {
  value: T
  onChange: (v: T) => void
  options: { key: T; label: string; count?: number }[]
  label: string
}

/** Pill switch: light track, dark-green selected segment (same green as the main buttons). */
export function Segmented<T extends string>({ value, onChange, options, label }: Props<T>) {
  return (
    <div role="tablist" aria-label={label} className="flex h-12 rounded-full bg-track p-1">
      {options.map(o => (
        <button
          key={o.key}
          type="button"
          role="tab"
          aria-selected={value === o.key}
          onClick={() => onChange(o.key)}
          className={`h-full flex-1 rounded-full text-label transition-colors ${value === o.key ? 'bg-accent text-white' : 'text-ink'}`}
        >
          {o.label}
          {o.count != null && <span className={`ml-2 ${value === o.key ? 'text-white/70' : 'text-ink-muted'}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  )
}
