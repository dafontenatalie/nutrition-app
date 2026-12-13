import { mealForTime } from './ask'
import { scalePer100g, sumMacros } from './nutrition'
import { MEALS, MEAL_LABELS, type DailyTarget, type Food, type FoodLog, type Meal } from './types'

/**
 * The Today headline: a status badge plus one short, data-driven message.
 * Plain rules, no AI. The walk tip is informational only: targets are never adjusted.
 */
export type Status = 'on' | 'watch' | 'off'

export interface Headline {
  status: Status | null
  /** Title split into runs so numbers can be bold. */
  title: { text: string; bold?: boolean }[]
  summary: string | null
  suggestion: (FoodPick & { meal: Meal }) | null
}

export interface FoodPick {
  food: Food
  grams: number
  kcal: number
}

/** Within this many kcal of the target counts as on target. */
export const TOLERANCE_KCAL = 50
/** Rough energy cost of brisk walking for an adult (~60 kg). Shown in the summary so it's not a black box. */
export const WALK_KCAL_PER_KM = 60

const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const lower = (m: Meal) => MEAL_LABELS[m].toLowerCase()
const weekday = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' })
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** Kilometres of walking to burn `kcal`, rounded up to the next 0.5 km. */
export const walkKm = (kcal: number) => Math.max(0.5, Math.ceil((kcal / WALK_KCAL_PER_KM) * 2) / 2)

/** Meals with nothing logged yet, from the meal of the moment onwards. */
export function upcomingMeals(logs: FoodLog[], now = new Date()): Meal[] {
  const from = MEALS.indexOf(mealForTime(now))
  return MEALS.filter((m, i) => i >= from && !logs.some(l => l.meal === m))
}

/** Saved foods whose usual portion fits the meal's budget; most-used first. */
export function suggestFoods(foods: Food[], budget: number, n = 3): FoodPick[] {
  if (budget < 40) return []
  return foods
    .filter(f => f.default_grams && f.default_grams > 0 && f.kcal_100g > 0)
    .map(f => ({ food: f, grams: f.default_grams!, kcal: scalePer100g(f, f.default_grams!).kcal }))
    .filter(x => x.kcal >= budget * 0.5 && x.kcal <= budget + TOLERANCE_KCAL / 2)
    .sort((a, b) => b.food.use_count - a.food.use_count || Math.abs(budget - a.kcal) - Math.abs(budget - b.kcal))
    .slice(0, n)
}

/** The best single suggestion (used by the Today headline). */
export const suggestFood = (foods: Food[], budget: number): FoodPick | null => suggestFoods(foods, budget, 1)[0] ?? null

interface Input {
  date: string
  today: string
  target: DailyTarget | null
  logs: FoodLog[]
  foods: Food[]
  now?: Date
}

export function headline({ date, today, target, logs, foods, now = new Date() }: Input): Headline {
  const none = { suggestion: null }
  if (!target) return { status: null, title: [{ text: 'Set your targets to get daily tips' }], summary: 'Open your profile to add them.', ...none }
  if (date > today) return { status: null, title: [{ text: `Nothing planned for ${weekday(date)} yet` }], summary: null, ...none }

  const eaten = sumMacros(logs).kcal
  const left = target.kcal - eaten
  const over = -left

  if (date < today) {
    if (logs.length === 0) return { status: null, title: [{ text: 'Nothing logged this day' }], summary: null, ...none }
    return over > TOLERANCE_KCAL
      ? { status: 'off', title: [{ text: 'You ended ' }, { text: `${int(over)} kcal`, bold: true }, { text: ' over' }], summary: `${int(eaten)} of ${int(target.kcal)} kcal on ${weekday(date)}.`, ...none }
      : { status: 'on', title: [{ text: 'You stayed on target' }], summary: `${int(eaten)} of ${int(target.kcal)} kcal on ${weekday(date)}.`, ...none }
  }

  // Today
  if (over > TOLERANCE_KCAL) {
    const km = walkKm(over)
    return {
      status: 'off',
      title: [{ text: `${km.toLocaleString('en-GB')} km walk`, bold: true }, { text: ' can bring you back to target' }],
      summary: `You’re ${int(over)} kcal over. Brisk walking burns about ${WALK_KCAL_PER_KM} kcal per km.`,
      ...none,
    }
  }

  const upcoming = upcomingMeals(logs, now)
  const mealKcal = (m: Meal) => target.meals?.[m]?.kcal ?? 0
  const hasMealPlan = !!target.meals && Object.keys(target.meals).length > 0
  const planned = upcoming.reduce((s, m) => s + mealKcal(m), 0)
  const plannedMeals = upcoming.filter(m => mealKcal(m) > 0)

  const short = hasMealPlan ? plannedMeals.length > 0 && left < planned - TOLERANCE_KCAL : upcoming.length > 0 && left < target.kcal * 0.1
  if (short) {
    return {
      status: 'watch',
      title: left > 0
        ? [{ text: 'Hold on, you have only ' }, { text: `${int(left)} kcal`, bold: true }, { text: ' more' }]
        : [{ text: 'Hold on, you’ve reached today’s target' }],
      summary: hasMealPlan ? `Your plan still has ${list(plannedMeals.map(lower))} (${int(planned)} kcal).` : `Still to come: ${list(upcoming.map(lower))}.`,
      ...none,
    }
  }

  const next = hasMealPlan ? plannedMeals[0] : upcoming[0]
  if (next) {
    const budget = Math.min(hasMealPlan ? mealKcal(next) : left, left)
    const pick = suggestFood(foods, budget)
    if (pick) {
      return {
        status: 'on',
        title: [{ text: 'How about ' }, { text: pick.food.name, bold: true }, { text: ` for ${lower(next)}?` }],
        summary: `${int(pick.grams)} g is ${int(pick.kcal)} kcal${hasMealPlan ? `, within the ${int(mealKcal(next))} kcal planned` : ''}.`,
        suggestion: { ...pick, meal: next },
      }
    }
    return {
      status: 'on',
      title: [{ text: 'You have ' }, { text: `${int(left)} kcal`, bold: true }, { text: ' left today' }],
      summary: hasMealPlan ? `Next up: ${lower(next)}, about ${int(mealKcal(next))} kcal.` : `Next up: ${lower(next)}.`,
      ...none,
    }
  }

  return Math.abs(left) <= TOLERANCE_KCAL
    ? { status: 'on', title: [{ text: 'You’re right on target' }], summary: 'All meals are logged for today.', ...none }
    : { status: 'on', title: [{ text: 'You have ' }, { text: `${int(left)} kcal`, bold: true }, { text: ' left today' }], summary: 'All planned meals are logged.', ...none }
}
