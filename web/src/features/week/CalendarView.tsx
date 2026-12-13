import { useEffect, useState } from 'react'
import { errorMessage, fetchActivityByDate, fetchBurnPlans, fetchDayTotals, type DayTotal } from '../../lib/data'
import { burnGoalFor, type BurnPlan } from '../../lib/burnPlan'
import { addDays, startOfWeek, todayISO } from '../../lib/dates'

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** First day of the month containing `iso`, shifted by `n` months. */
const monthStart = (iso: string, n = 0) => {
  const [y, m] = iso.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
const monthTitle = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

/**
 * One activity-style ring: a dim track plus the progress arc. Past 100% the arc keeps going for a
 * second lap with a small shadowed cap, like the Apple Watch rings (no red, no warnings).
 */
function Ring({ r, stroke, ratio, color }: { r: number; stroke: number; ratio: number; color: string }) {
  const c = 2 * Math.PI * r
  const lap1 = Math.min(1, Math.max(0, ratio))
  const lap2 = Math.min(1, Math.max(0, ratio - 1))
  return (
    <g transform="rotate(-90 0 0)">
      <circle r={r} fill="none" stroke={color} strokeOpacity={0.22} strokeWidth={stroke} />
      {lap1 > 0 && <circle r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${lap1 * c} ${c}`} />}
      {lap2 > 0 && (
        <>
          <circle r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${lap2 * c} ${c}`} />
          {/* shaded cap at the tip of the second lap, as on the watch */}
          <circle
            cx={r * Math.cos(lap2 * 2 * Math.PI)}
            cy={r * Math.sin(lap2 * 2 * Math.PI)}
            r={stroke / 2}
            fill={color}
            style={{ filter: 'drop-shadow(1.5px 0 1px rgb(0 0 0 / 0.55))' }}
          />
        </>
      )}
    </g>
  )
}

/**
 * Month calendar in the Apple Watch Activity style: a dark screen, one set of rings per day.
 * Outer ring = eaten vs the food target; middle = total burned, inner = active, each vs that week's burn goal.
 * Tap a day to open it.
 */
export function CalendarView({ onClose, onOpenDay }: { onClose: () => void; onOpenDay: (date: string) => void }) {
  const today = todayISO()
  const [month, setMonth] = useState(monthStart(today))
  const [days, setDays] = useState<DayTotal[] | null>(null)
  const [act, setAct] = useState<Record<string, { total: number | null; active: number | null }>>({})
  const [plans, setPlans] = useState<BurnPlan[]>([])
  const [error, setError] = useState<string | null>(null)

  // Grid: Monday before the 1st through the Sunday after the month ends.
  const first = month
  const last = addDays(monthStart(month, 1), -1)
  const gridStart = startOfWeek(first)
  const cells: string[] = []
  for (let d = gridStart; d <= addDays(startOfWeek(last), 6); d = addDays(d, 1)) cells.push(d)

  useEffect(() => {
    setDays(null)
    setError(null)
    const dates = cells.filter(d => d >= first && d <= last)
    fetchDayTotals(dates).then(setDays, e => setError(errorMessage(e)))
    fetchActivityByDate(dates).then(setAct)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])
  useEffect(() => {
    fetchBurnPlans().then(setPlans)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const byDate = new Map((days ?? []).map(d => [d.date, d]))
  const isThisMonth = month === monthStart(today)
  const nav = 'flex size-11 items-center justify-center rounded-full text-lavender disabled:opacity-30'

  return (
    <div role="dialog" aria-modal="true" aria-label="Calendar" className="fixed inset-0 z-50 overflow-y-auto bg-ink text-white">
      <div className="mx-auto max-w-md px-4 pt-safe pb-10 md:max-w-2xl">
        <div className="flex items-center justify-between pt-4">
          <button onClick={onClose} className="rounded-full px-3 py-2 text-label text-lavender">Close</button>
          <div className="flex items-center">
            <button onClick={() => setMonth(m => monthStart(m, -1))} className={nav} aria-label="Previous month">‹</button>
            <h2 className="min-w-[150px] text-center text-body font-semibold">{monthTitle(month)}</h2>
            <button onClick={() => setMonth(m => monthStart(m, 1))} disabled={isThisMonth} className={nav} aria-label="Next month">›</button>
          </div>
          <button onClick={() => setMonth(monthStart(today))} disabled={isThisMonth} className="rounded-full px-3 py-2 text-label text-lavender disabled:opacity-0">
            Today
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-label text-ink-muted-on-dark">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ring-eaten" /> Eaten vs target</span>
          {plans.length > 0 && (
            <>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ring-burned" /> Burned vs goal</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ring-active" /> Active vs goal</span>
            </>
          )}
        </div>

        {error && <p className="mt-4 rounded-block border border-empty-on-dark p-4 text-sm">{error}</p>}

        <div className="mt-6 grid grid-cols-7 gap-y-1 text-center">
          {WEEKDAYS.map((d, i) => (
            <span key={i} aria-hidden className="pb-2 text-label text-ink-muted-on-dark">{d}</span>
          ))}
          {cells.map(date => {
            const inMonth = date >= first && date <= last
            if (!inMonth) return <span key={date} aria-hidden />
            const d = byDate.get(date)
            const future = date > today
            const eatenRatio = d?.target && d.target.kcal > 0 ? d.eaten.kcal / d.target.kcal : null
            const a = act[date]
            const g = burnGoalFor(plans, date)
            const totalRatio = g ? (a?.total ?? 0) / g.total : null
            const activeRatio = g && g.active > 0 ? (a?.active ?? 0) / g.active : null
            const label = `${new Date(date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${
              d ? `eaten ${int(d.eaten.kcal)}${d.target ? ` of ${int(d.target.kcal)}` : ''} kcal` : 'loading'
            }${a?.total != null ? `, burned ${int(a.total)}${g ? ` of ${int(g.total)}` : ''}` : ''}${a?.active != null ? `, active ${int(a.active)}${g ? ` of ${int(g.active)}` : ''}` : ''}`
            return (
              <button
                key={date}
                onClick={() => onOpenDay(date)}
                disabled={future}
                aria-label={label}
                aria-current={date === today ? 'date' : undefined}
                className="flex flex-col items-center gap-1 rounded-tile py-1.5 disabled:opacity-40"
              >
                <span className={`tabular flex size-6 items-center justify-center rounded-full text-label ${date === today ? 'bg-lavender text-ink' : ''}`}>
                  {Number(date.slice(8))}
                </span>
                <span className="w-full max-w-[52px] px-0.5">
                  {future || !d ? (
                    <svg viewBox="-20 -20 40 40" className="w-full" aria-hidden><circle r={17} fill="none" stroke="var(--empty-on-dark)" strokeWidth={5} /></svg>
                  ) : (
                    <DayRingsFluid eaten={eatenRatio} burned={totalRatio} active={activeRatio} />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** Three concentric rings, as on the watch: eaten (outer), total burned, active (inner). Scales with the cell. */
function DayRingsFluid({ eaten, burned, active }: { eaten: number | null; burned: number | null; active: number | null }) {
  return (
    <svg viewBox="-20 -20 40 40" className="w-full" aria-hidden>
      <Ring r={17} stroke={5} ratio={eaten ?? 0} color="var(--ring-eaten)" />
      {burned != null && <Ring r={11.5} stroke={5} ratio={burned} color="var(--ring-burned)" />}
      {active != null && <Ring r={6} stroke={5} ratio={active} color="var(--ring-active)" />}
    </svg>
  )
}
