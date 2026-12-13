import { addDays, badgeDate, todayISO } from '../../lib/dates'

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg viewBox="0 0 6.292 8.8" width="7" height="9" aria-hidden className={dir === 'right' ? 'rotate-180' : ''}>
    <path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" />
  </svg>
)

/** ‹ SAT 12 DEC › — the outlined date chip; tapping the chip jumps back to today. No days after today. */
export function DateSwitcher({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const isToday = date === todayISO()
  const arrow = 'flex h-9 w-7 items-center justify-center text-ink'
  return (
    <div className="flex items-center justify-center">
      <button onClick={() => onChange(addDays(date, -1))} className={arrow} aria-label="Previous day">
        <Chevron dir="left" />
      </button>
      <button
        onClick={() => onChange(todayISO())}
        disabled={isToday}
        aria-label={isToday ? `Today, ${badgeDate(date)}` : `${badgeDate(date)}, back to today`}
        className="tabular rounded-chip border border-accent-on-dark px-2.5 py-1 text-label text-ink"
      >
        {badgeDate(date)}
      </button>
      <button onClick={() => onChange(addDays(date, 1))} disabled={date >= todayISO()} className={`${arrow} disabled:opacity-25`} aria-label="Next day">
        <Chevron dir="right" />
      </button>
    </div>
  )
}
