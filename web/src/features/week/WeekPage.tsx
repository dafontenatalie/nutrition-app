import { useEffect, useState } from 'react'
import { errorMessage, fetchDayTotals, type DayTotal } from '../../lib/data'
import { addDays, startOfWeek, todayISO, weekDays } from '../../lib/dates'
import { fmt } from '../../lib/nutrition'
import { WeekBlock } from './WeekBlock'
import { ChatIcon } from '../../app/BottomBar'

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
export function WeekPage({ onOpenDay, onChat }: { onOpenDay: (date: string) => void; onChat: () => void }) {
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
      <div className="flex gap-2 pt-4">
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
        <button onClick={onChat} aria-label="Chat" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-white shadow-[0_6px_20px_rgba(17,24,26,0.18)]">
          <ChatIcon />
        </button>
      </div>

      {error && <p className="rounded-card border border-line p-4 text-sm">{error}</p>}
      {days && <div className="pt-6 pb-2"><WeekBlock days={days} selected={thisWeek ? todayISO() : ''} onPickDay={onOpenDay} /></div>}

      {days && (
        <section className="rise mx-4 rounded-block bg-ink p-4 text-white">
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
          className="rise mx-4 flex w-[calc(100%-2rem)] items-center justify-between gap-3 rounded-block border border-ink px-4 py-4 text-left"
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
