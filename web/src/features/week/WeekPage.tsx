import { useEffect, useState } from 'react'
import { errorMessage, fetchBurnedByDate, fetchDayTotals, type DayTotal } from '../../lib/data'
import { addDays, startOfWeek, todayISO, weekDays } from '../../lib/dates'
import { fmt } from '../../lib/nutrition'
import { WeekBlock } from './WeekBlock'
import { CalendarView } from './CalendarView'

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
  const [calendar, setCalendar] = useState(false)
  const [anchor, setAnchor] = useState(todayISO())
  const [days, setDays] = useState<DayTotal[] | null>(null)
  const [burned, setBurned] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setDays(null)
    fetchDayTotals(weekDays(anchor)).then(setDays, e => setError(errorMessage(e)))
    fetchBurnedByDate(weekDays(anchor)).then(setBurned)
  }, [anchor])

  const monday = startOfWeek(anchor)
  const thisWeek = monday === startOfWeek(todayISO())
  const logged = (days ?? []).filter(d => d.eaten.kcal > 0)
  const avg = logged.length ? logged.reduce((s, d) => s + d.eaten.kcal, 0) / logged.length : 0

  return (
    <div className="space-y-2">
      <div className="flex gap-2 pt-4 md:px-4">
        <section className="rise flex flex-1 items-center rounded-card bg-ink px-5 py-3.5 text-white">
          <button onClick={() => setAnchor(a => addDays(a, -7))} aria-label="Previous week" className="text-lavender">
            <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden className="-rotate-90"><path d="M20.4 19.146L16 15.384L11.6 19.146L11.6 15.934L15.186 12.854L16.814 12.854L20.4 15.934L20.4 19.146Z" fill="currentColor" /></svg>
          </button>
          <p className="tabular flex-1 text-center leading-4">
            <span className="block text-[12px] font-medium text-ink-muted-on-dark">Week</span>
            <span className="block font-ui text-label">{range(monday)}</span>
          </p>
          <button onClick={() => setAnchor(a => addDays(a, 7))} disabled={thisWeek} aria-label="Next week" className="text-lavender disabled:opacity-30">
            <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden className="rotate-90"><path d="M20.4 19.146L16 15.384L11.6 19.146L11.6 15.934L15.186 12.854L16.814 12.854L20.4 15.934L20.4 19.146Z" fill="currentColor" /></svg>
          </button>
        </section>
        <button onClick={() => setCalendar(true)} aria-label="Calendar" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-white shadow-[0_6px_20px_rgba(17,24,26,0.18)]">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
            <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
          </svg>
        </button>
      </div>

      {error && <p className="rounded-card border border-line p-4 text-sm">{error}</p>}

      {/* Wide screens: chart + average on the left, day rows on the right */}
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-8 md:px-4 lg:gap-12">
        <div className="space-y-2 md:sticky md:top-6 md:self-start">
          {days && <div className="pt-6 pb-2 md:px-0"><WeekBlock days={days} burned={burned} selected={thisWeek ? todayISO() : ''} onPickDay={onOpenDay} /></div>}
          {days && (
            <section className="rise mx-4 rounded-block bg-ink p-4 text-white md:mx-0">
              <p className="text-label text-ink-muted-on-dark">Average on logged days</p>
              <p className="tabular mt-1">
                <span className="text-display">{int(avg)}</span>
                <span className="text-body text-ink-muted-on-dark"> kcal · {logged.length} of 7 days</span>
              </p>
            </section>
          )}
        </div>

        <div className="mt-2 space-y-2 px-4 md:mt-6 md:px-0">
          {days?.map(d => (
            <button
              key={d.date}
              onClick={() => onOpenDay(d.date)}
              disabled={d.date > todayISO()}
              className="rise flex w-full items-center justify-between gap-3 rounded-block border border-ink px-4 py-4 text-left disabled:border-line disabled:text-ink-muted"
            >
              <span className="min-w-0 truncate text-body">{label(d.date)}</span>
              <span className="tabular flex shrink-0 items-center gap-3 text-body">
                <span className="whitespace-nowrap">
                  {int(d.eaten.kcal)}
                  {d.target && <span className="text-ink-muted"> / {int(d.target.kcal)}<span className="hidden min-[360px]:inline"> kcal</span></span>}
                </span>
                <span className="hidden whitespace-nowrap text-label text-ink-muted min-[400px]:inline">P {fmt(d.eaten.protein_g)}</span>
                <span aria-hidden className="text-ink-muted">›</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {calendar && (
        <CalendarView
          onClose={() => setCalendar(false)}
          onOpenDay={d => {
            setCalendar(false)
            onOpenDay(d)
          }}
        />
      )}
    </div>
  )
}
