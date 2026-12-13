import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, fetchActivitySince, fetchBurnPlans, saveBurnPlan } from '../../lib/data'
import { burnGoalFor, planFromThisWeek, recentAverage, type BurnPlan } from '../../lib/burnPlan'
import { addDays, todayISO } from '../../lib/dates'
import { parseNumber } from '../../lib/nutrition'
import { NumberField } from '../../components/ui/NumberField'

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
type Fields = Record<'total' | 'active' | 'totalStep' | 'activeStep' | 'totalMax' | 'activeMax', string>
const EMPTY: Fields = { total: '', active: '', totalStep: '25', activeStep: '25', totalMax: '', activeMax: '' }

/**
 * Burn goals (Garmin total and active kcal per day) that rise every Monday by a set step, up to an
 * optional cap. Saving starts the plan from this week with the numbers entered; past weeks keep
 * their goals. Reference only: food targets never change.
 */
export function BurnGoalForm() {
  const today = todayISO()
  const [plans, setPlans] = useState<BurnPlan[]>([])
  const [f, setF] = useState<Fields>(EMPTY)
  const [state, setState] = useState<{ saving: boolean; saved: boolean; error: string | null; note: string | null }>({ saving: false, saved: false, error: null, note: null })

  const fill = (ps: BurnPlan[]) => {
    const g = burnGoalFor(ps, today)
    if (!g) return
    setF({
      total: String(g.total),
      active: String(g.active),
      totalStep: String(g.plan.total_step_kcal),
      activeStep: String(g.plan.active_step_kcal),
      totalMax: g.plan.total_max_kcal != null ? String(g.plan.total_max_kcal) : '',
      activeMax: g.plan.active_max_kcal != null ? String(g.plan.active_max_kcal) : '',
    })
  }
  useEffect(() => {
    fetchBurnPlans().then(ps => { setPlans(ps); fill(ps) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const set = (k: keyof Fields) => (v: string) => { setF(s => ({ ...s, [k]: v })); setState(s => ({ ...s, saved: false })) }
  const num = (v: string) => (v.trim() === '' ? null : Math.round(parseNumber(v)))

  async function useAverage() {
    try {
      const rows = await fetchActivitySince(addDays(today, -15))
      const total = recentAverage(rows.map(r => ({ activity_date: r.activity_date, value: r.total_kcal })), today, 14, 50)
      const active = recentAverage(rows.map(r => ({ activity_date: r.activity_date, value: r.active_kcal })), today, 14, 10)
      if (total == null) return setState(s => ({ ...s, note: 'No Garmin data in the last two weeks yet.' }))
      setF(s => ({ ...s, total: String(total), active: active != null ? String(active) : s.active }))
      setState(s => ({ ...s, saved: false, note: 'Filled in from your last 14 days. Save to use it.' }))
    } catch (e) {
      setState(s => ({ ...s, error: errorMessage(e) }))
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = { total: num(f.total), active: num(f.active), totalStep: num(f.totalStep) ?? 0, activeStep: num(f.activeStep) ?? 0, totalMax: num(f.totalMax), activeMax: num(f.activeMax) }
    const bad =
      v.total == null || v.total < 500 || v.total > 10000 ? 'Total burned: enter 500–10,000.'
      : v.active == null || v.active < 0 || v.active > 5000 ? 'Active: enter 0–5,000.'
      : v.totalStep < 0 || v.totalStep > 500 || v.activeStep < 0 || v.activeStep > 500 ? 'Weekly increase: enter 0–500.'
      : v.totalMax != null && (v.totalMax < 500 || v.totalMax > 10000) ? 'Total cap: enter 500–10,000 or leave empty.'
      : v.activeMax != null && (v.activeMax < 0 || v.activeMax > 5000) ? 'Active cap: enter 0–5,000 or leave empty.'
      : null
    if (bad) return setState({ saving: false, saved: false, error: bad, note: null })
    setState({ saving: true, saved: false, error: null, note: null })
    try {
      const plan = planFromThisWeek(today, {
        total_kcal: v.total!, active_kcal: v.active!, total_step_kcal: v.totalStep, active_step_kcal: v.activeStep,
        total_max_kcal: v.totalMax, active_max_kcal: v.activeMax,
      })
      await saveBurnPlan(plan)
      const ps = [...plans.filter(p => p.starts_on !== plan.starts_on), plan]
      setPlans(ps)
      setState({ saving: false, saved: true, error: null, note: null })
    } catch (err) {
      setState({ saving: false, saved: false, error: errorMessage(err), note: null })
    }
  }

  const now = burnGoalFor(plans, today)
  const next = burnGoalFor(plans, addDays(today, 7))

  return (
    <form onSubmit={submit} className="mb-8 space-y-4">
      <div>
        <h2 className="text-title">Burn goals</h2>
        <p className="mt-1 text-label text-ink-muted">
          Calories burned per day, from Garmin. They go up every Monday by the amount you choose, until they reach the cap. For reference only: your food targets stay as they are.
        </p>
      </div>

      {now && (
        <p className="tabular rounded-block bg-ink px-4 py-3 text-label text-white">
          This week: <b>{int(now.total)}</b> total · <b>{int(now.active)}</b> active
          {next && (next.total !== now.total || next.active !== now.active) && (
            <span className="text-ink-muted-on-dark"> · from Monday {int(next.total)} · {int(next.active)}</span>
          )}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <NumberField id="burn-total" label="Total this week" suffix="kcal" value={f.total} onChange={set('total')} />
        <NumberField id="burn-active" label="Active this week" suffix="kcal" value={f.active} onChange={set('active')} />
        <NumberField id="burn-total-step" label="Total + each week" suffix="kcal" value={f.totalStep} onChange={set('totalStep')} />
        <NumberField id="burn-active-step" label="Active + each week" suffix="kcal" value={f.activeStep} onChange={set('activeStep')} />
        <NumberField id="burn-total-max" label="Total stops at" suffix="kcal" value={f.totalMax} onChange={set('totalMax')} />
        <NumberField id="burn-active-max" label="Active stops at" suffix="kcal" value={f.activeMax} onChange={set('activeMax')} />
      </div>
      <p className="text-label text-ink-muted">Leave "stops at" empty to keep increasing. Set the weekly increase to 0 to keep a goal steady.</p>

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={state.saving} className="rounded-button bg-ink px-5 py-2.5 text-label text-white disabled:opacity-50">
          {state.saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={useAverage} className="rounded-button border border-ink px-5 py-2.5 text-label text-ink">
          Use my 14-day average
        </button>
      </div>
      <div role="status">
        {state.saved && <p className="text-label text-status-on">Saved. Applies from this Monday; earlier weeks keep their goals.</p>}
        {state.note && <p className="text-label text-ink-muted">{state.note}</p>}
        {state.error && <p className="text-label text-status-off">{state.error}</p>}
      </div>
    </form>
  )
}
