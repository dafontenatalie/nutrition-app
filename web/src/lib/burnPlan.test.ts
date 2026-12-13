import { describe, expect, it } from 'vitest'
import { burnGoalFor, recentAverage, type BurnPlan } from './burnPlan'

const plan = (o: Partial<BurnPlan> = {}): BurnPlan => ({
  starts_on: '2026-12-07', total_kcal: 2000, active_kcal: 450, total_step_kcal: 25, active_step_kcal: 25,
  total_max_kcal: 2250, active_max_kcal: 700, ...o,
})

describe('burnGoalFor', () => {
  it('is null before any plan', () => {
    expect(burnGoalFor([plan()], '2026-12-06')).toBeNull()
  })
  it('uses the base goals for the whole first week', () => {
    expect(burnGoalFor([plan()], '2026-12-07')).toMatchObject({ total: 2000, active: 450, week: 1 })
    expect(burnGoalFor([plan()], '2026-12-13')).toMatchObject({ total: 2000, active: 450, week: 1 })
  })
  it('steps up each Monday', () => {
    expect(burnGoalFor([plan()], '2026-12-14')).toMatchObject({ total: 2025, active: 475, week: 2 })
    expect(burnGoalFor([plan()], '2026-12-28')).toMatchObject({ total: 2075, active: 525, week: 4 })
  })
  it('stops at the caps', () => {
    expect(burnGoalFor([plan()], '2027-06-01')).toMatchObject({ total: 2250, active: 700 })
  })
  it('keeps steady when the step is 0', () => {
    expect(burnGoalFor([plan({ total_step_kcal: 0, active_step_kcal: 0 })], '2027-02-01')).toMatchObject({ total: 2000, active: 450 })
  })
  it('a later plan takes over from its Monday; earlier days keep the old plan', () => {
    const plans = [plan(), plan({ starts_on: '2026-12-21', total_kcal: 1900, active_kcal: 400 })]
    expect(burnGoalFor(plans, '2026-12-20')).toMatchObject({ total: 2025, active: 475 })
    expect(burnGoalFor(plans, '2026-12-21')).toMatchObject({ total: 1900, active: 400, week: 1 })
  })
})

describe('recentAverage', () => {
  it('averages complete days only, ignoring today and empty days', () => {
    const rows = [
      { activity_date: '2026-12-13', value: 900 }, // today, partial
      { activity_date: '2026-12-12', value: 2010 },
      { activity_date: '2026-12-11', value: 1990 },
      { activity_date: '2026-12-10', value: null },
    ]
    expect(recentAverage(rows, '2026-12-13')).toBe(2000)
  })
  it('is null with no data', () => {
    expect(recentAverage([], '2026-12-13')).toBeNull()
  })
})
