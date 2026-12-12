import { todayISO } from '../../lib/dates'
import type { DayTotal } from '../../lib/data'

const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const int = (n: number) => Math.round(n).toLocaleString('en-GB')

interface Props {
  days: DayTotal[]
  /** Highlighted day (defaults to today). */
  selected?: string
  onDetails?: () => void
  onPickDay?: (date: string) => void
  tall?: boolean
}

/** 7 vertical bars Mon–Sun: filled height = kcal / target over an empty track. */
export function WeekBlock({ days, selected = todayISO(), onDetails, onPickDay, tall = false }: Props) {
  return (
    <section aria-label="This week" className="rise rounded-card bg-ink p-5 text-white">
      <div className="flex items-center justify-between">
        <p className="text-label text-ink-muted-on-dark">This week</p>
        {onDetails && (
          <button onClick={onDetails} className="rounded-full border border-empty-on-dark px-3 py-1 text-label text-white">
            Details
          </button>
        )}
      </div>
      <div className={`mt-4 grid grid-cols-7 gap-2 ${tall ? 'h-40' : 'h-28'}`}>
        {days.map((d, i) => {
          const pct = d.target && d.target.kcal > 0 ? Math.min(1, d.eaten.kcal / d.target.kcal) : d.eaten.kcal > 0 ? 1 : 0
          const isSel = d.date === selected
          const text = `${new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' })}: ${int(d.eaten.kcal)}${d.target ? ` of ${int(d.target.kcal)}` : ''} kcal`
          return (
            <button
              key={d.date}
              onClick={() => onPickDay?.(d.date)}
              disabled={!onPickDay}
              aria-label={text}
              aria-current={isSel ? 'date' : undefined}
              className="flex h-full flex-col items-center gap-2"
            >
              <span className="relative w-full flex-1 overflow-hidden rounded-[10px] bg-empty-on-dark">
                <span
                  className={`seg-filled absolute inset-x-0 bottom-0 rounded-[10px] bg-accent-on-dark ${isSel ? '' : 'opacity-60'}`}
                  style={{ height: `${pct * 100}%`, animationDelay: `${i * 40}ms` }}
                />
              </span>
              <span className={`text-label ${isSel ? 'text-white' : 'text-ink-muted-on-dark'}`}>{LETTER[i]}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
