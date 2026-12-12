import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, fetchActivity, fetchFoods, fetchLogs, fetchTargetFor } from '../../lib/data'
import { syncGarmin, shouldAutoSync } from '../../lib/garmin'
import { addDays, formatDayTitle, todayISO } from '../../lib/dates'
import { fmt, sumMacros } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type Activity, type DailyActivity, type DailyTarget, type Food, type FoodLog, type Meal } from '../../lib/types'
import { BurnedCard } from '../activity/BurnedCard'
import { AskSheet } from '../ask/AskSheet'
import { MacroRings } from './MacroRings'
import { LogSheet } from './LogSheet'

type SheetState = { mode: 'add'; meal: Meal } | { mode: 'edit'; log: FoodLog } | null

export function TodayPage({ onGoToTargets }: { onGoToTargets: () => void }) {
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

  // Sync Garmin once when the app opens (and at most every 15 min).
  const autoSynced = useRef(false)
  useEffect(() => {
    if (autoSynced.current || !shouldAutoSync()) return
    autoSynced.current = true
    sync()
  }, [sync])

  const eaten = sumMacros(logs)
  const isToday = date === todayISO()

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <button onClick={() => setDate(d => addDays(d, -1))} className="rounded-full px-3 py-2 text-xl text-muted" aria-label="Previous day">
          ‹
        </button>
        <button onClick={() => setDate(todayISO())} className="text-center" disabled={isToday}>
          <h1 className="text-xl font-semibold tracking-tight">{formatDayTitle(date)}</h1>
          {!isToday && <span className="text-xs text-brand">Back to today</span>}
        </button>
        <button onClick={() => setDate(d => addDays(d, 1))} className="rounded-full px-3 py-2 text-xl text-muted" aria-label="Next day">
          ›
        </button>
      </header>

      {error && (
        <div className="rounded-xl bg-over/10 p-3 text-sm text-over">
          {error}{' '}
          <button className="underline" onClick={load}>
            Retry
          </button>
        </div>
      )}

      <MacroRings eaten={eaten} target={target} />

      {!loading && !target && (date >= todayISO() ? (
        <button onClick={onGoToTargets} className="w-full rounded-2xl border border-dashed border-line p-3 text-sm text-brand">
          Set your daily targets to see progress →
        </button>
      ) : (
        <p className="text-center text-xs text-muted">No targets were set for this day.</p>
      ))}

      <button
        onClick={() => setAsking(true)}
        className="flex w-full items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-left text-sm text-muted"
      >
        <span aria-hidden className="text-brand">✦</span> Ask or log: “150 g salmón para cenar”
      </button>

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

      <div className="space-y-3">
        {MEALS.map(meal => {
          const items = logs.filter(l => l.meal === meal)
          const total = sumMacros(items)
          const mealTarget = target?.meals?.[meal]
          const mealLeft = mealTarget ? mealTarget.kcal - total.kcal : null
          return (
            <section key={meal} className="rounded-2xl bg-surface">
              <div className="flex items-center justify-between px-4 pt-3 pb-2">
                <div>
                  <h2 className="font-medium">{MEAL_LABELS[meal]}</h2>
                  {mealTarget ? (
                    <p className="tabular text-xs text-muted">
                      {fmt(total.kcal)} / {fmt(mealTarget.kcal)} kcal ·{' '}
                      <span className={mealLeft! < 0 ? 'text-over' : ''}>
                        {mealLeft! < 0 ? `${fmt(-mealLeft!)} over` : `${fmt(mealLeft!)} left`}
                      </span>
                    </p>
                  ) : (
                    items.length > 0 && <p className="tabular text-xs text-muted">{fmt(total.kcal)} kcal</p>
                  )}
                </div>
                <button
                  onClick={() => setSheet({ mode: 'add', meal })}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/10 text-xl text-brand"
                  aria-label={`Add food to ${MEAL_LABELS[meal]}`}
                >
                  +
                </button>
              </div>
              {mealTarget && mealTarget.kcal > 0 && (
                <div className="mx-4 mb-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                  <div
                    className={`h-full rounded-full ${total.kcal > mealTarget.kcal ? 'bg-over' : 'bg-brand'}`}
                    style={{ width: `${Math.min(100, (total.kcal / mealTarget.kcal) * 100)}%` }}
                  />
                </div>
              )}
              {items.length > 0 && (
                <ul className="divide-y divide-line border-t border-line">
                  {items.map(l => (
                    <li key={l.id}>
                      <button onClick={() => setSheet({ mode: 'edit', log: l })} className="flex w-full items-center justify-between px-4 py-3 text-left">
                        <span className="min-w-0">
                          <span className="block truncate text-sm">{l.label}</span>
                          <span className="tabular block text-xs text-muted">
                            {l.grams ? `${fmt(l.grams)} g · ` : ''}P {fmt(l.protein_g)} · C {fmt(l.carbs_g)} · F {fmt(l.fat_g)}
                          </span>
                        </span>
                        <span className="tabular shrink-0 pl-3 text-sm">{fmt(l.kcal)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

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
