import { startOfWeek } from './dates'

/** A burn plan row: goals for its first week, how much they rise each Monday, and optional caps. */
export interface BurnPlan {
  starts_on: string // a Monday
  total_kcal: number
  active_kcal: number
  total_step_kcal: number
  active_step_kcal: number
  total_max_kcal: number | null
  active_max_kcal: number | null
}

export interface BurnGoal {
  total: number
  active: number
  /** 1 = the plan's first week. */
  week: number
  plan: BurnPlan
}

const days = (from: string, to: string) => Math.round((Date.parse(to + 'T12:00Z') - Date.parse(from + 'T12:00Z')) / 864e5)
const ramp = (base: number, step: number, weeks: number, max: number | null) => {
  const v = base + step * weeks
  return max != null && step > 0 ? Math.min(Math.max(base, max), v) : v
}

/** Goals in effect on `date`: the latest plan started on or before it, stepped up once per whole week. */
export function burnGoalFor(plans: BurnPlan[], date: string): BurnGoal | null {
  const plan = plans.filter(p => p.starts_on <= date).sort((a, b) => (a.starts_on < b.starts_on ? 1 : -1))[0]
  if (!plan) return null
  const weeks = Math.floor(days(plan.starts_on, date) / 7)
  return {
    total: ramp(plan.total_kcal, plan.total_step_kcal, weeks, plan.total_max_kcal),
    active: ramp(plan.active_kcal, plan.active_step_kcal, weeks, plan.active_max_kcal),
    week: weeks + 1,
    plan,
  }
}

/**
 * A plan for this week with the given goals, keeping the current plan's weekly steps and caps.
 * Saving it replaces any plan already starting this Monday; earlier weeks are untouched.
 */
export function planFromThisWeek(today: string, goals: Omit<BurnPlan, 'starts_on'>): BurnPlan {
  return { starts_on: startOfWeek(today), ...goals }
}

/** Average of the last `n` complete days with data (today excluded, it's partial), rounded to `to`. */
export function recentAverage(rows: { activity_date: string; value: number | null }[], today: string, n = 14, to = 10): number | null {
  const vals = rows
    .filter(r => r.activity_date < today && r.value != null && r.value > 0)
    .sort((a, b) => (a.activity_date < b.activity_date ? 1 : -1))
    .slice(0, n)
    .map(r => r.value as number)
  if (vals.length === 0) return null
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length / to) * to
}
