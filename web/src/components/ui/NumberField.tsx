interface Props {
  label: string
  value: string
  onChange: (v: string) => void
  suffix?: string
  autoFocus?: boolean
  id: string
}

/** Text input with decimal keypad; accepts "12,5" (parsed by parseNumber). */
export function NumberField({ label, value, onChange, suffix, autoFocus, id }: Props) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <div className="flex items-center rounded-xl border border-line bg-surface focus-within:border-brand">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          onChange={e => onChange(e.target.value)}
          className="tabular w-full min-w-0 rounded-xl bg-transparent px-3 py-2.5 outline-none"
        />
        {suffix && <span className="pr-3 text-sm text-muted">{suffix}</span>}
      </div>
    </label>
  )
}
