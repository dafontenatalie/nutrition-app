import { useCallback, useEffect, useRef, useState } from 'react'
import { AmbientGlow } from '../../components/ui/AmbientGlow'
import { burnGoalFor, type BurnPlan } from '../../lib/burnPlan'
import { errorMessage, fetchActivity, fetchBurnPlans, fetchDisplayName, fetchFoods, fetchLogs, fetchTargetFor } from '../../lib/data'
import { syncGarmin, shouldAutoSync } from '../../lib/garmin'
import { todayISO } from '../../lib/dates'
import { fmt, sumMacros } from '../../lib/nutrition'
import { mealForTime } from '../../lib/ask'
import { headline, type Status } from '../../lib/headline'
import { SegmentedBar } from '../../components/ui/SegmentedBar'
import { DateSwitcher } from '../../components/ui/DateSwitcher'
import { MEALS, MEAL_LABELS, type Activity, type DailyActivity, type DailyTarget, type Food, type FoodLog, type Macros, type Meal } from '../../lib/types'
import { AskSheet } from '../ask/AskSheet'
import { LogSheet } from './LogSheet'
import { MealCard } from './MealCard'
import { ShapeBox, sideBySidePath } from '../../components/ui/JoinedShape'

type SheetState = { mode: 'add'; meal: Meal; food?: Food } | null

export type TodayRequest = { kind: 'log' | 'chat'; n: number } | null

const int = (n: number) => Math.round(n).toLocaleString('en-GB')

const STATUS: Record<Status, { label: string; className: string }> = {
  on: { label: 'On target', className: 'bg-status-on' },
  watch: { label: 'Watch out', className: 'bg-status-watch' },
  off: { label: 'Off target', className: 'bg-status-off' },
}

const initials = (name: string | null) =>
  (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]!.toUpperCase())
    .join('') || '·'

interface Props {
  date: string
  onDateChange: (date: string) => void
  onGoToTargets: () => void
  onSettings: () => void
  onViewDetails: (meal: Meal) => void
  request?: TodayRequest
}

export function TodayPage({ date, onDateChange, onGoToTargets, onSettings, onViewDetails, request }: Props) {
  const [name, setName] = useState<string | null>(null)
  const [burnPlans, setBurnPlans] = useState<BurnPlan[]>([])
  const [open, setOpen] = useState<Set<Meal>>(() => new Set([mealForTime()]))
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

  useEffect(() => {
    setOpen(new Set(date === todayISO() ? [mealForTime()] : []))
  }, [date])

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
    fetchBurnPlans().then(setBurnPlans)
  }, [])

  // Bottom bar "+": Add food opens the add sheet for the meal of the moment; Chat opens Ask.
  // A request already handled before this page mounted (you came back from Week or Diary) must not reopen it.
  const handledRequest = useRef(request?.n ?? 0)
  useEffect(() => {
    if (!request || request.n === handledRequest.current) return
    handledRequest.current = request.n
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
  const burned = activity.day?.total_kcal ?? null
  const active = activity.day?.active_kcal ?? null
  const burnGoal = burnGoalFor(burnPlans, date)
  const h = loading ? null : headline({ date, today: todayISO(), target, logs, foods })

  return (
    <div>
      {/* positioned against the page (not this column), so it spans the screen and scrolls with the content */}
      <AmbientGlow />
      <div className="relative">
        {/* Avatar → profile & settings */}
        <div className="flex justify-end pt-4 pr-1">
          <button onClick={onSettings} aria-label="Profile and settings" className="flex size-[50px] items-center justify-center rounded-full glass-dark text-[20px] font-medium text-white">
            {initials(name)}
          </button>
        </div>

        <div className="px-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-8 lg:gap-12">
        <div className="md:sticky md:top-6 md:self-start">
        {/* Headline */}
        <section aria-live="polite" className="mt-4 min-h-[162px]">
          {h && (
            <div className="rise flex max-w-[330px] flex-col items-start gap-4 md:max-w-[440px]">
              {h.status && (
                <span className={`rounded-chip px-2.5 py-1 text-label uppercase text-white ${STATUS[h.status].className}`}>{STATUS[h.status].label}</span>
              )}
              <div className="flex flex-col gap-1 text-[#081f24]">
                <h1 className="text-headline">
                  {h.title.map((r, i) => (r.bold ? <b key={i} className="font-bold">{r.text}</b> : <span key={i}>{r.text}</span>))}
                </h1>
                {h.summary && <p className="max-w-[270px] text-body md:max-w-[360px]">{h.summary}</p>}
              </div>
              {h.suggestion && (
                <button
                  onClick={() => setSheet({ mode: 'add', meal: h.suggestion!.meal, food: h.suggestion!.food })}
                  className="rounded-button bg-accent-on-dark px-6 py-2 text-label text-ink"
                >
                  + Log it
                </button>
              )}
              {!target && date >= todayISO() && (
                <button onClick={onGoToTargets} className="rounded-button bg-accent-on-dark px-6 py-2 text-label text-ink">
                  Set targets
                </button>
              )}
            </div>
          )}
        </section>

        <div className="mt-12 space-y-4">
          <DateSwitcher date={date} onChange={onDateChange} />

          {error && (
            <div className="rounded-block border border-ink p-4 text-sm">
              {error}{' '}
              <button className="font-medium underline" onClick={load}>Retry</button>
            </div>
          )}

          {/* Consumed + Burned: two tiles joined by a bridge */}
          <section aria-label="Calories" className="rise" key={`cal-${date}-${loading}`}>
            <ShapeBox tone="dark" path={sideBySidePath}>
            <div className="grid grid-cols-2 gap-1">
            <Tile label="Consumed" value={int(eaten.kcal)} max={target?.kcal ?? null} raw={eaten.kcal} />
            <button
              onClick={sync}
              disabled={garmin.syncing || !garmin.enabled}
              aria-label={`Burned ${burned != null ? int(burned) : 'unknown'}${burnGoal ? ` of ${int(burnGoal.total)}` : ''} kcal${isToday ? ' so far' : ''}, active ${active != null ? int(active) : 'unknown'}${burnGoal ? ` of ${int(burnGoal.active)}` : ''}. Tap to sync Garmin.`}
              className="relative h-full text-left"
            >
              <Tile
                as="div"
                label={garmin.syncing ? 'Burned · syncing…' : 'Burned'}
                value={burned != null ? int(burned) : '–'}
                max={burnGoal?.total ?? null}
                raw={burned ?? 0}
                sub={
                  active != null || burnGoal
                    ? `Active ${active != null ? int(active) : '–'}${burnGoal ? ` / ${int(burnGoal.active)}` : ''}`
                    : undefined
                }
              />
            </button>
            </div>
            </ShapeBox>
          </section>
          {garmin.error && <p className="px-1 text-label text-ink-muted">Garmin: {garmin.error}</p>}

        </div>
        </div>

        <div className="mt-4 space-y-4 md:mt-4">
          {MEALS.map(meal => {
            const items = logs.filter(l => l.meal === meal)
            const total = sumMacros(items)
            const mt = target?.meals?.[meal]
            const summary = mt ? `${int(total.kcal)}/${int(mt.kcal)} kcal` : `${int(total.kcal)} kcal`
            const hasFood = items.length > 0
            // The meal of the moment is the dark block (as in the design); the others open as outlines.
            const current = isToday && meal === mealForTime()
            return (
              <MealCard key={meal} title={MEAL_LABELS[meal]} summary={summary} open={open.has(meal)} tone={current ? 'dark' : 'outline'} onToggle={() => toggle(meal)}>
                <MacroColumns total={total} target={mt} dark={current} bars={hasFood} />
                <div className="mt-6 space-y-2">
                  <button
                    onClick={() => setSheet({ mode: 'add', meal })}
                    className="w-full rounded-button bg-accent-on-dark px-4 py-2 text-label text-ink"
                    aria-label={`Add food to ${MEAL_LABELS[meal]}`}
                  >
                    + Add
                  </button>
                  {hasFood && (
                    <button
                      onClick={() => onViewDetails(meal)}
                      className={`w-full rounded-button border px-4 py-2 text-label ${current ? 'border-accent-on-dark text-[#fafaf8]' : 'border-ink text-ink'}`}
                    >
                      View details
                    </button>
                  )}
                </div>
              </MealCard>
            )
          })}
        </div>
        </div>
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
          mode="add"
          meal={sheet.meal}
          food={sheet.food}
          date={date}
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

function Tile({ label, value, max, raw, sub, as = 'section' }: { label: string; value: string; max: number | null; raw: number; sub?: string; as?: 'section' | 'div' }) {
  const El = as
  return (
    <El className="relative h-full p-4 text-white">
      <p className="text-[11px] leading-4 font-medium text-[#fafaf8]">{label}</p>
      <p className="tabular mt-1 flex flex-wrap items-baseline gap-x-1">
        <span className="whitespace-nowrap text-[20px] leading-6 font-semibold">{value}</span>
        {max != null && <span className="whitespace-nowrap text-label text-ink-muted-on-dark">/ {int(max)} kcal</span>}
      </p>
      {max != null && (
        <div className="mt-1">
          <SegmentedBar value={raw} max={max} unit="kcal" label={label} segments={10} tone="dark" showOver={false} />
        </div>
      )}
      {sub && <p className="tabular mt-2 text-[11px] leading-4 text-ink-muted-on-dark">{sub} kcal</p>}
    </El>
  )
}

/** Protein, carbs and fat for one meal; bars once anything is logged. */
function MacroColumns({ total, target, dark, bars }: { total: Macros; target?: Macros; dark: boolean; bars: boolean }) {
  const cols = [
    { label: 'Protein', value: total.protein_g, max: target?.protein_g },
    { label: 'Carbs', value: total.carbs_g, max: target?.carbs_g },
    { label: 'Fat', value: total.fat_g, max: target?.fat_g },
  ]
  return (
    <div className="grid grid-cols-3 gap-3 min-[400px]:gap-4">
      {cols.map(c => (
        <div key={c.label} className="min-w-0">
          <p className={`text-label ${dark ? 'text-[#fafaf8]' : 'text-ink'}`}>{c.label}</p>
          <p className="tabular mt-1.5 flex flex-wrap items-baseline gap-x-1">
            <span className="text-[20px] leading-6 font-semibold">{fmt(c.value)}</span>
            {c.max != null && <span className={`text-label ${dark ? 'text-ink-muted-on-dark' : 'text-ink-muted'}`}>/ {fmt(c.max)} g</span>}
          </p>
          {bars && c.max != null && c.max > 0 && (
            <div className="mt-1.5">
              <SegmentedBar value={c.value} max={c.max} unit="g" label={c.label} segments={8} tone={dark ? 'dark' : 'light'} showOver={false} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
