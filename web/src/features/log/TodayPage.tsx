import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, fetchActivity, fetchDisplayName, fetchFoods, fetchLogs, fetchTargetFor } from '../../lib/data'
import { syncGarmin, shouldAutoSync } from '../../lib/garmin'
import { addDays, formatDayTitle, todayISO } from '../../lib/dates'
import { fmt, sumMacros } from '../../lib/nutrition'
import { mealForTime } from '../../lib/ask'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { SegmentedBar } from '../../components/ui/SegmentedBar'
import { StatTile } from '../../components/ui/StatTile'
import { MEALS, MEAL_LABELS, type Activity, type DailyActivity, type DailyTarget, type Food, type FoodLog, type Meal } from '../../lib/types'
import { BurnedCard } from '../activity/BurnedCard'
import { AskSheet } from '../ask/AskSheet'
import { MEAL_TIMES } from './mealTimes'
import { LogSheet } from './LogSheet'

type SheetState = { mode: 'add'; meal: Meal } | { mode: 'edit'; log: FoodLog } | null

export type TodayRequest = { kind: 'log' | 'chat'; n: number } | null

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function TodayPage({ onGoToTargets, request }: { onGoToTargets: () => void; request?: TodayRequest }) {
  const [name, setName] = useState<string | null>(null)
  const [date, setDate] = useState(todayISO())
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

  const macros = [
    { label: 'Protein', value: eaten.protein_g, max: target?.protein_g },
    { label: 'Carbs', value: eaten.carbs_g, max: target?.carbs_g },
    { label: 'Fat', value: eaten.fat_g, max: target?.fat_g },
  ]

  return (
    <div className="space-y-3">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div className="min-w-0">
          <h1 className="text-title">{name ? `Hi ${name}` : 'Hi'}</h1>
          <p className="text-label text-ink-muted mt-1">{longDate(date)}</p>
        </div>
        <div className="flex shrink-0 items-center rounded-full bg-surface p-1">
          <button onClick={() => setDate(d => addDays(d, -1))} className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-ink-muted" aria-label="Previous day">
            ‹
          </button>
          <button onClick={() => setDate(todayISO())} disabled={isToday} className="px-1 text-label text-ink" aria-label={isToday ? 'Today' : 'Back to today'}>
            {formatDayTitle(date)}
          </button>
          <button onClick={() => setDate(d => addDays(d, 1))} className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-ink-muted" aria-label="Next day">
            ›
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-tile bg-surface p-4 text-sm">
          {error}{' '}
          <button className="font-medium text-accent underline" onClick={load}>
            Retry
          </button>
        </div>
      )}

      <Card tone="dark" label="Calories" index={0} key={`hero-${date}-${loading}`}>
        <p className="text-label text-ink-muted-on-dark">{isToday ? 'Calories today' : 'Calories'}</p>
        <p className="tabular mt-2">
          <span className="text-display">{int(eaten.kcal)}</span>
          {target && <span className="text-body text-ink-muted-on-dark"> / {int(target.kcal)} kcal</span>}
          {!target && <span className="text-body text-ink-muted-on-dark"> kcal</span>}
        </p>
        {target ? (
          <div className="mt-4">
            <SegmentedBar value={eaten.kcal} max={target.kcal} unit="kcal" label="Calories" size="hero" tone="dark" />
          </div>
        ) : (
          !loading &&
          (date >= todayISO() ? (
            <button onClick={onGoToTargets} className="mt-3 text-label text-accent-on-dark">
              Set your daily targets →
            </button>
          ) : (
            <p className="mt-3 text-label text-ink-muted-on-dark">No targets were set for this day.</p>
          ))
        )}
        <div className="mt-6 grid grid-cols-3 gap-4">
          {macros.map(m => (
            <StatTile key={m.label} tone="dark" label={m.label} value={fmt(m.value)} unit={m.max != null ? `/ ${fmt(m.max)} g` : 'g'}>
              {m.max != null && <SegmentedBar value={m.value} max={m.max} unit="g" label={m.label} segments={10} tone="dark" showOver={false} />}
            </StatTile>
          ))}
        </div>
      </Card>

      {garmin.enabled && (activity.day || activity.workouts.length > 0 || garmin.syncing || garmin.error || isToday) && (
        <BurnedCard
          isToday={isToday}
          day={activity.day}
          workouts={activity.workouts}
          eatenKcal={eaten.kcal}
          syncing={garmin.syncing}
          syncError={garmin.error}
          onSync={sync}
        />
      )}

      {MEALS.map((meal, idx) => {
        const items = logs.filter(l => l.meal === meal)
        const total = sumMacros(items)
        const mealTarget = target?.meals?.[meal]
        return (
          <Card key={`${meal}-${date}-${loading}`} index={idx + 1} label={MEAL_LABELS[meal]}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-body font-semibold">
                {MEAL_LABELS[meal]}
                {MEAL_TIMES[meal] && <span className="text-label font-medium text-ink-muted"> · {MEAL_TIMES[meal]}</span>}
              </h2>
              {(mealTarget || items.length > 0) && (
                <Badge>{mealTarget ? `${int(total.kcal)} / ${int(mealTarget.kcal)} kcal` : `${int(total.kcal)} kcal`}</Badge>
              )}
            </div>
            {mealTarget && mealTarget.kcal > 0 && (
              <div className="mt-3">
                <SegmentedBar value={total.kcal} max={mealTarget.kcal} unit="kcal" label={`${MEAL_LABELS[meal]} calories`} />
              </div>
            )}
            {items.length > 0 ? (
              <ul className="mt-3 -mx-2">
                {items.map(l => (
                  <li key={l.id}>
                    <button
                      onClick={() => setSheet({ mode: 'edit', log: l })}
                      className="flex w-full items-center justify-between gap-3 rounded-tile px-2 py-2.5 text-left hover:bg-bg"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-body">{l.label}</span>
                        {l.grams ? <span className="tabular block text-label text-ink-muted">{fmt(l.grams)} g</span> : null}
                      </span>
                      <span className="tabular shrink-0 text-body">{int(l.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-label text-ink-muted">Nothing logged yet</p>
            )}
            <button
              onClick={() => setSheet({ mode: 'add', meal })}
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-bg px-3 py-1.5 text-label text-ink"
              aria-label={`Add food to ${MEAL_LABELS[meal]}`}
            >
              <span aria-hidden className="text-accent">+</span> Add
            </button>
          </Card>
        )
      })}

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
