import { useCallback, useEffect, useState } from 'react'
import { errorMessage, fetchFoods, fetchLogs, fetchTargetFor } from '../../lib/data'
import { fmt, sumMacros } from '../../lib/nutrition'
import { DateSwitcher } from '../../components/ui/DateSwitcher'
import { SegmentedBar } from '../../components/ui/SegmentedBar'
import { MEALS, MEAL_LABELS, type DailyTarget, type Food, type FoodLog, type Meal } from '../../lib/types'
import { MEAL_TIMES } from '../log/mealTimes'
import { LogSheet } from '../log/LogSheet'

const int = (n: number) => Math.round(n).toLocaleString('en-GB')

type SheetState = { mode: 'add'; meal: Meal } | { mode: 'edit'; log: FoodLog } | null

/** A day's entries, by meal, opened from Week. Tap a food to edit or delete it. */
export function DiaryPage({ date, onDateChange, focusMeal, onBack }: { date: string; onDateChange: (d: string) => void; focusMeal: Meal | null; onBack: () => void }) {
  const [logs, setLogs] = useState<FoodLog[] | null>(null)
  const [target, setTarget] = useState<DailyTarget | null>(null)
  const [foods, setFoods] = useState<Food[]>([])
  const [error, setError] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetState>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [l, t, f] = await Promise.all([fetchLogs(date), fetchTargetFor(date), fetchFoods()])
      setLogs(l)
      setTarget(t)
      setFoods(f)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [date])

  useEffect(() => {
    load()
  }, [load])

  // "View details" on Today lands here, scrolled to that meal.
  useEffect(() => {
    if (focusMeal && logs) document.getElementById(`diary-${focusMeal}`)?.scrollIntoView({ block: 'start' })
  }, [focusMeal, logs])

  const eaten = sumMacros(logs ?? [])

  return (
    <div className="space-y-4 px-4 pt-6">
      <div className="space-y-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start md:gap-8 md:space-y-0 lg:gap-12">
      <div className="space-y-4 md:sticky md:top-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-label text-ink">
        <svg viewBox="0 0 6.292 8.8" width="7" height="9" aria-hidden><path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" /></svg>
        Week
      </button>
      <h1 className="text-headline">Day</h1>
      <DateSwitcher date={date} onChange={onDateChange} />
      {error && <p className="rounded-block border border-ink p-4 text-sm">{error}</p>}

      <section aria-label="Day total" className="rise rounded-block bg-ink p-4 text-white">
        <p className="text-[11px] leading-4 font-medium text-[#fafaf8]">Eaten</p>
        <p className="tabular mt-1 flex flex-wrap items-baseline gap-x-1">
          <span className="text-[20px] leading-6 font-semibold">{int(eaten.kcal)}</span>
          {target && <span className="text-label text-ink-muted-on-dark">/ {int(target.kcal)} kcal</span>}
        </p>
        {target && (
          <div className="mt-1">
            <SegmentedBar value={eaten.kcal} max={target.kcal} unit="kcal" label="Calories" tone="dark" />
          </div>
        )}
        <dl className="tabular mt-4 grid grid-cols-3 gap-4">
          {([['Protein', eaten.protein_g, target?.protein_g], ['Carbs', eaten.carbs_g, target?.carbs_g], ['Fat', eaten.fat_g, target?.fat_g]] as const).map(([l, v, m]) => (
            <div key={l}>
              <dt className="text-label text-[#fafaf8]">{l}</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-1">
                <span className="text-body font-semibold">{fmt(v)}</span>
                {m != null && <span className="whitespace-nowrap text-label text-ink-muted-on-dark">/ {fmt(m)} g</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
      {logs &&
        MEALS.map(meal => {
          const items = logs.filter(l => l.meal === meal)
          const total = sumMacros(items)
          const mt = target?.meals?.[meal]
          return (
            <section key={meal} id={`diary-${meal}`} aria-label={MEAL_LABELS[meal]} className="rise scroll-mt-4 rounded-block border border-ink px-4 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="text-body">
                  {MEAL_LABELS[meal]}
                  {MEAL_TIMES[meal] && <span className="text-label text-ink-muted"> · {MEAL_TIMES[meal]}</span>}
                </h2>
                <p className="tabular text-body">{mt ? `${int(total.kcal)}/${int(mt.kcal)} kcal` : `${int(total.kcal)} kcal`}</p>
              </div>
              {items.length > 0 ? (
                <ul className="-mx-2 mt-2">
                  {items.map(l => (
                    <li key={l.id}>
                      <button onClick={() => setSheet({ mode: 'edit', log: l })} className="flex w-full items-center justify-between gap-3 rounded-tile px-2 py-2 text-left hover:bg-track/50">
                        <span className="min-w-0">
                          <span className="block truncate text-body">{l.label}</span>
                          <span className="tabular block text-label text-ink-muted">
                            {l.grams ? `${fmt(l.grams)} g · ` : ''}P {fmt(l.protein_g)} · C {fmt(l.carbs_g)} · F {fmt(l.fat_g)}
                          </span>
                        </span>
                        <span className="tabular shrink-0 text-body">{int(l.kcal)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-label text-ink-muted">Nothing logged</p>
              )}
              <button onClick={() => setSheet({ mode: 'add', meal })} className="mt-3 rounded-button bg-accent-on-dark px-4 py-2 text-label text-ink" aria-label={`Add food to ${MEAL_LABELS[meal]}`}>
                + Add
              </button>
            </section>
          )
        })}
      </div>
      </div>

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
