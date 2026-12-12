import { todayISO } from '../../lib/dates'
import type { DayTotal } from '../../lib/data'

const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const int = (n: number) => Math.round(n).toLocaleString('en-GB')

interface Props {
  days: DayTotal[]
  /** Highlighted day (defaults to today). */
  selected?: string
  onPickDay?: (date: string) => void
}

/** 7 vertical bars Mon–Sun on the light frame: filled height = kcal / target. */
export function WeekBlock({ days, selected = todayISO(), onPickDay }: Props) {
  return (
    <section aria-label="Calories by day" className="rise grid h-[184px] grid-cols-7 gap-2 px-5">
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
            <span className="relative w-full flex-1 overflow-hidden rounded-[10px] bg-track">
              <span className="seg-filled absolute inset-x-0 bottom-0 rounded-[10px] bg-accent-on-dark" style={{ height: `${pct * 100}%`, animationDelay: `${i * 40}ms` }} />
            </span>
            <span className={`text-label ${isSel ? 'font-semibold text-ink' : 'text-ink-muted'}`}>{LETTER[i]}</span>
          </button>
        )
      })}
    </section>
  )
}
