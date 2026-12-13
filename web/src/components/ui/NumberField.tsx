/** Shared look for text fields: soft rounded box, ink outline and a lavender ring on focus. */
export const FIELD_LABEL = 'mb-1.5 block text-label text-ink-muted'
export const FIELD_BOX =
  'flex items-center rounded-tile border border-ink/15 bg-white/60 transition-colors focus-within:border-ink focus-within:ring-[3px] focus-within:ring-lavender'
export const FIELD_INPUT = 'w-full min-w-0 bg-transparent px-4 py-3 text-body text-ink outline-none placeholder:text-ink-muted'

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
      <span className={FIELD_LABEL}>{label}</span>
      <div className={FIELD_BOX}>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          value={value}
          onChange={e => onChange(e.target.value)}
          className={`tabular ${FIELD_INPUT}`}
        />
        {suffix && <span className="pr-4 text-label text-ink-muted">{suffix}</span>}
      </div>
    </label>
  )
}
