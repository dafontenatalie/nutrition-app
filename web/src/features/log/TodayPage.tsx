import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, fetchActivity, fetchDayTotals, fetchDisplayName, type DayTotal, fetchFoods, fetchLogs, fetchTargetFor } from '../../lib/data'
import { syncGarmin, shouldAutoSync } from '../../lib/garmin'
import { addDays, badgeDate, todayISO, weekDays } from '../../lib/dates'
import { fmt, sumMacros } from '../../lib/nutrition'
import { mealForTime } from '../../lib/ask'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { SegmentedBar } from '../../components/ui/SegmentedBar'
import { StatTile } from '../../components/ui/StatTile'
import { MEALS, MEAL_LABELS, type Activity, type DailyActivity, type DailyTarget, type Food, type FoodLog, type Meal } from '../../lib/types'
import { WeekBlock } from '../week/WeekBlock'
import { AskSheet } from '../ask/AskSheet'
import { MEAL_TIMES } from './mealTimes'
import { LogSheet } from './LogSheet'

type SheetState = { mode: 'add'; meal: Meal } | { mode: 'edit'; log: FoodLog } | null

export type TodayRequest = { kind: 'log' | 'chat'; n: number } | null

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const weekday = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' })

interface Props {
  date: string
  onDateChange: (date: string) => void
  onGoToTargets: () => void
  onSettings: () => void
  onWeekDetails: () => void
  request?: TodayRequest
}

export function TodayPage({ date, onDateChange, onGoToTargets, onSettings, onWeekDetails, request }: Props) {
  const [name, setName] = useState<string | null>(null)
  const setDate = (f: (d: string) => string) => onDateChange(f(date))
  const [open, setOpen] = useState<Set<Meal>>(new Set())
  const [week, setWeek] = useState<DayTotal[] | null>(null)
  const [logs, setLogs] = useState<FoodLog[]>([])
  const [target, setTarget] = useState<DailyTarget | null>(null)
  const [foods, setFoods] = useState<Food[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetState>(null)
  const [asking, setAsking] = useState(false)
  const [activity, setActivity] = useState<{ day: DailyActivity | null; workouts: Activity[] }>({ day: null, workouts: [] })
  const [garmin, setGarmin] = useState<{ enabled: boolean; syncing: boolean; error: string | null }>({ enabled: true, syncing: false, error: null })

  const load = useCallback(async () => {
    setError(null)
    try {
      const [l, t, f, a] = await Promise.all([fetchLogs(date), fetchTargetFor(date), fetchFoods(),
        // Garmin data is optional: never let it block the food log
        fetchActivity(date).catch(() => ({ day: null, workouts: [] }))])
      setLogs(l)
      setTarget(t)
      setFoods(f)
      setActivity(a)
      fetchDayTotals(weekDays(date)).then(setWeek, () => setWeek(null))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [date])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  const sync = useCallback(async () => {
    setGarmin(g => ({ ...g, syncing: true, error: null }))
    const r = await syncGarmin()
    if (r.ok) {
      setGarmin({ enabled: true, syncing: false, error: null })
      setActivity(await fetchActivity(date).catch(() => activity))
    } else {
      setGarmin({ enabled: !r.notConfigured, syncing: false, error: r.notConfigured ? null : r.error })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  useEffect(() => {
    fetchDisplayName().then(setName).catch(() => setName(null))
  }, [])

  // Bottom bar: Log (+) opens the add sheet for the meal of the moment; Chat opens Ask.
  useEffect(() => {
    if (!request) return
    if (request.kind === 'chat') setAsking(true)
    else setSheet({ mode: 'add', meal: date === todayISO() ? mealForTime() : 'lunch' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.n])

  // Sync Garmin once when the app opens (and at most every 15 min).
  const autoSynced = useRef(false)
  useEffect(() => {
    if (autoSynced.current || !shouldAutoSync()) return
    autoSynced.current = true
    sync()
  }, [sync])

  const eaten = sumMacros(logs)
  const isToday = date === todayISO()
  const toggle = (m: Meal) => setOpen(o => { const n = new Set(o); if (n.has(m)) n.delete(m); else n.add(m); return n })
  const day = activity.day
  const showBurned = garmin.enabled && (day || garmin.syncing || garmin.error)
  const roundBtn = 'flex h-9 w-9 items-center justify-center rounded-full text-lg text-ink-muted-on-dark hover:text-white'

  return (
    <div className="space-y-2">
      {/* 1. Header */}
      <Card label="Header" index={0} className="!py-3 !pl-5 !pr-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-body font-semibold">Nutri</p>
          <div className="flex items-center">
            <button onClick={() => setDate(d => addDays(d, -1))} className={roundBtn} aria-label="Previous day">‹</button>
            <button onClick={() => onDateChange(todayISO())} disabled={isToday} aria-label={isToday ? 'Today' : 'Back to today'}>
              <Badge tone="onDark" uppercase>{badgeDate(date)}</Badge>
            </button>
            <button onClick={() => setDate(d => addDays(d, 1))} className={roundBtn} aria-label="Next day">›</button>
            <button onClick={onSettings} className={roundBtn} aria-label="Settings">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </Card>

      {/* 2. Greeting */}
      <Card label="Greeting" index={1}>
        <h1 className="text-title">
          {name ? `${name},` : 'Hi,'}
          <br />
          <span className="text-ink-muted-on-dark">{isToday ? 'here’s today' : `here’s ${weekday(date)}`}</span>
        </h1>
      </Card>

      {error && (
        <div className="rounded-card border border-line p-4 text-sm">
          {error}{' '}
          <button className="font-medium text-accent underline" onClick={load}>Retry</button>
        </div>
      )}

      {/* 3. Calories */}
      <Card label="Calories" index={2} key={`cal-${date}-${loading}`}>
        <p className="text-label">
          Calories
          <span className="text-ink-muted-on-dark">{target ? ` of ${int(target.kcal)} kcal` : ' · no target'}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="tabular text-display">{int(eaten.kcal)}</p>
          {target ? (
            <div className="min-w-[220px] flex-1">
              <SegmentedBar value={eaten.kcal} max={target.kcal} unit="kcal" label="Calories" size="hero" tone="dark" />
            </div>
          ) : (
            !loading &&
            (date >= todayISO() ? (
              <button onClick={onGoToTargets} className="rounded-[18px] bg-accent-on-dark px-4 py-2 text-label text-ink">
                Set daily targets
              </button>
            ) : (
              <p className="text-label text-ink-muted-on-dark">No targets were set for this day.</p>
            ))
          )}
        </div>
      </Card>

      {/* 4. Macros (2-up + 1), Garmin burned slots in at the end */}
      <Card label="Macros" index={3} key={`mac-${date}-${loading}`}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-5">
          {[
            { label: 'Protein', value: eaten.protein_g, max: target?.protein_g },
            { label: 'Carbs', value: eaten.carbs_g, max: target?.carbs_g },
            { label: 'Fat', value: eaten.fat_g, max: target?.fat_g, wide: true },
          ].map(m => (
            <div key={m.label} className={m.wide ? 'col-span-2' : ''}>
              <StatTile tone="dark" label={m.label} value={fmt(m.value)} unit={m.max != null ? `/ ${fmt(m.max)} g` : 'g'}>
                {m.max != null && <SegmentedBar value={m.value} max={m.max} unit="g" label={m.label} segments={m.wide ? 20 : 10} tone="dark" showOver={!!m.wide} />}
              </StatTile>
            </div>
          ))}
          {showBurned && (
            <div className="col-span-2 border-t border-empty-on-dark pt-4">
              <div className="flex items-baseline justify-between">
                <p className="text-label text-ink-muted-on-dark">Burned{isToday && day ? ' so far' : ''} · Garmin</p>
                <button onClick={sync} disabled={garmin.syncing} className="text-label text-accent-on-dark disabled:text-ink-muted-on-dark">
                  {garmin.syncing ? 'Syncing…' : 'Sync ↻'}
                </button>
              </div>
              {garmin.error && <p className="mt-1 text-label text-white">{garmin.error}</p>}
              {day && (
                <p className="tabular mt-1.5">
                  <span className="text-[20px] leading-6 font-semibold">{day.total_kcal != null ? int(day.total_kcal) : '–'}</span>
                  <span className="text-label text-ink-muted-on-dark">
                    {' '}kcal · {day.active_kcal != null ? int(day.active_kcal) : '–'} active · {day.steps != null ? int(day.steps) : '–'} steps
                    {activity.workouts.length > 0 && ` · ${activity.workouts.map(w => w.name).join(', ')}`}
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* 5. Meals: outline rows that expand into a dark block */}
      {MEALS.map((meal, idx) => {
        const items = logs.filter(l => l.meal === meal)
        const total = sumMacros(items)
        const mealTarget = target?.meals?.[meal]
        const isOpen = open.has(meal)
        const summary = mealTarget ? `${int(total.kcal)} / ${int(mealTarget.kcal)} kcal` : `${int(total.kcal)} kcal`
        return (
          <section
            key={meal}
            aria-label={MEAL_LABELS[meal]}
            style={{ animationDelay: `${(idx + 4) * 40}ms` }}
            className={`rise rounded-card transition-colors ${isOpen ? 'bg-ink text-white' : 'border border-line'}`}
          >
            <button onClick={() => toggle(meal)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
              <span className="min-w-0 truncate text-body font-semibold">
                {MEAL_LABELS[meal]}
                {MEAL_TIMES[meal] && (
                  <span className={`text-label font-medium ${isOpen ? 'text-ink-muted-on-dark' : 'text-ink-muted'}`}> · {MEAL_TIMES[meal]}</span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className={`tabular text-label ${isOpen ? 'text-white' : 'text-ink'}`}>{summary}</span>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className={`transition-transform ${isOpen ? 'rotate-90' : ''} ${isOpen ? 'text-ink-muted-on-dark' : 'text-ink-muted'}`}>
                  <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {isOpen && (
              <div className="px-5 pb-5">
                {mealTarget && mealTarget.kcal > 0 && (
                  <SegmentedBar value={total.kcal} max={mealTarget.kcal} unit="kcal" label={`${MEAL_LABELS[meal]} calories`} tone="dark" />
                )}
                {items.length > 0 ? (
                  <ul className="mt-3 -mx-2">
                    {items.map(l => (
                      <li key={l.id}>
                        <button
                          onClick={() => setSheet({ mode: 'edit', log: l })}
                          className="flex w-full items-center justify-between gap-3 rounded-tile px-2 py-2.5 text-left hover:bg-empty-on-dark"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-body">{l.label}</span>
                            {l.grams ? <span className="tabular block text-label text-ink-muted-on-dark">{fmt(l.grams)} g</span> : null}
                          </span>
                          <span className="tabular shrink-0 text-body">{int(l.kcal)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-label text-ink-muted-on-dark">Nothing logged yet</p>
                )}
                <button
                  onClick={() => setSheet({ mode: 'add', meal })}
                  className="mt-4 inline-flex items-center gap-1 rounded-[18px] bg-accent-on-dark px-4 py-2 text-label text-ink"
                  aria-label={`Add food to ${MEAL_LABELS[meal]}`}
                >
                  + Add
                </button>
              </div>
            )}
          </section>
        )
      })}

      {/* 6. Week */}
      {week && <WeekBlock days={week} selected={date} onDetails={onWeekDetails} onPickDay={d => onDateChange(d)} />}

      {asking && (
        <AskSheet
          date={date}
          isToday={isToday}
          foods={foods}
          target={target}
          eaten={eaten}
          burned={activity.day}
          onClose={() => setAsking(false)}
          onLogged={() => {
            setAsking(false)
            load()
          }}
        />
      )}

      {sheet && (
        <LogSheet
          {...(sheet.mode === 'add' ? { mode: 'add' as const, meal: sheet.meal, date } : { mode: 'edit' as const, log: sheet.log })}
          foods={foods}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            load()
          }}
        />
      )}
    </div>
  )
}
