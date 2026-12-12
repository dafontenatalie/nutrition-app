import type { Meal } from '../../lib/types'

/** Times from the nutritionist's plan, shown next to each meal (display only). */
export const MEAL_TIMES: Record<Meal, string | null> = {
  breakfast: '09:30',
  morning_snack: null,
  lunch: '12:30',
  dessert: 'after lunch',
  afternoon_snack: '16:00',
  dinner: '19:30',
}
