import { useEffect, useState } from 'react'
import { errorMessage, fetchDayTotals, type DayTotal } from '../../lib/data'
import { addDays, startOfWeek, todayISO, weekDays } from '../../lib/dates'
import { fmt } from '../../lib/nutrition'
import { WeekBlock } from './WeekBlock'

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const label = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

const range = (monday: string) => {
  const end = addDays(monday, 6)
  const f = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', opts)
  return monday.slice(5, 7) === end.slice(5, 7)
    ? `${f(monday, { day: 'numeric' })} – ${f(end, { day: 'numeric', month: 'short' })}`
    : `${f(monday, { day: 'numeric', month: 'short' })} – ${f(end, { day: 'numeric', month: 'short' })}`
}

/** Week tab: the bars plus one outline row per day; tap a day to open it. */
export function WeekPage({ onOpenDay }: { onOpenDay: (date: string) => void }) {
  const [anchor, setAnchor] = useState(todayISO())
  const [days, setDays] = useState<DayTotal[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setDays(null)
    fetchDayTotals(weekDays(anchor)).then(setDays, e => setError(errorMessage(e)))
  }, [anchor])

  const monday = startOfWeek(anchor)
  const thisWeek = monday === startOfWeek(todayISO())
  const logged = (days ?? []).filter(d => d.eaten.kcal > 0)
  const avg = logged.length ? logged.reduce((s, d) => s + d.eaten.kcal, 0) / logged.length : 0

  return (
    <div className="space-y-2">
      <section className="rise flex items-center justify-between rounded-card bg-ink px-5 py-4 text-white">
        <button onClick={() => setAnchor(a => addDays(a, -7))} aria-label="Previous week" className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-ink-muted-on-dark">
          ‹
        </button>
        <p className="tabular text-label">{range(monday)}</p>
        <button onClick={() => setAnchor(a => addDays(a, 7))} disabled={thisWeek} aria-label="Next week" className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-ink-muted-on-dark disabled:opacity-30">
          ›
        </button>
      </section>

      {error && <p className="rounded-card border border-line p-4 text-sm">{error}</p>}
      {days && <WeekBlock days={days} selected={thisWeek ? todayISO() : ''} onPickDay={onOpenDay} tall />}

      {days && (
        <section className="rise rounded-card bg-ink p-5 text-white">
          <p className="text-label text-ink-muted-on-dark">Average on logged days</p>
          <p className="tabular mt-1">
            <span className="text-display">{int(avg)}</span>
            <span className="text-body text-ink-muted-on-dark"> kcal · {logged.length} of 7 days</span>
          </p>
        </section>
      )}

      {days?.map(d => (
        <button
          key={d.date}
          onClick={() => onOpenDay(d.date)}
          className="rise flex w-full items-center justify-between gap-3 rounded-card border border-line px-5 py-4 text-left"
        >
          <span className="text-body">{label(d.date)}</span>
          <span className="tabular flex items-center gap-3 text-body">
            <span>
              {int(d.eaten.kcal)}
              {d.target && <span className="text-ink-muted"> / {int(d.target.kcal)} kcal</span>}
            </span>
            <span className="hidden text-label text-ink-muted min-[380px]:inline">P {fmt(d.eaten.protein_g)}</span>
            <span aria-hidden className="text-ink-muted">›</span>
          </span>
        </button>
      ))}
    </div>
  )
}
