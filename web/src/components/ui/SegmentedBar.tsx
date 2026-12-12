interface Props {
  value: number
  max: number
  /** Unit for the over-target badge, e.g. "kcal" or "g". */
  unit: string
  label: string
  segments?: number
  size?: 'hero' | 'compact'
  tone?: 'light' | 'dark'
  /** Show the "+120 kcal" badge when over (off for tight spaces). */
  showOver?: boolean
}

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-GB')

/**
 * Progress as N rounded segments. Over target: every segment filled plus a neutral "+x" badge —
 * no red, no warnings.
 */
export function SegmentedBar({ value, max, unit, label, segments = 20, size = 'compact', tone = 'light', showOver = true }: Props) {
  const ratio = max > 0 ? Math.max(0, value) / max : 0
  // Full only when the target is reached; otherwise round down (min 1 once anything is logged).
  const filled = ratio >= 1 ? segments : value > 0 ? Math.min(segments - 1, Math.max(1, Math.floor(ratio * segments))) : 0
  const over = value - max
  const height = size === 'hero' ? 'h-7' : 'h-2.5'
  const on = tone === 'dark' ? 'bg-accent-on-dark' : 'bg-accent'
  const off = tone === 'dark' ? 'bg-empty-on-dark' : 'bg-line'
  const stagger = Math.min(20, 300 / segments)

  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
        aria-valuenow={Math.round(value)}
        aria-valuetext={`${fmtInt(value)} of ${fmtInt(max)} ${unit}${over > 0 ? `, ${fmtInt(over)} ${unit} over` : ''}`}
        className="grid flex-1 gap-1"
        style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            className={`${height} rounded-[4px] ${i < filled ? `${on} seg-filled` : off}`}
            style={i < filled ? { animationDelay: `${i * stagger}ms` } : undefined}
          />
        ))}
      </div>
      {showOver && over > 0.5 && (
        <span
          className={`tabular shrink-0 rounded-full px-2 py-0.5 text-label ${
            tone === 'dark' ? 'bg-empty-on-dark text-white' : 'bg-line text-ink'
          }`}
        >
          +{fmtInt(over)} {unit}
        </span>
      )}
    </div>
  )
}
