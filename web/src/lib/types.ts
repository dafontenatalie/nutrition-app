// Mirrors supabase/migrations. Replace with `supabase gen types typescript` output once linked.

export const MEALS = [
  'breakfast',
  'morning_snack',
  'lunch',
  'dessert',
  'afternoon_snack',
  'dinner',
] as const
export type Meal = (typeof MEALS)[number]

export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  morning_snack: 'Morning snack',
  lunch: 'Lunch',
  dessert: 'Dessert',
  afternoon_snack: 'Afternoon snack',
  dinner: 'Dinner',
}

export interface Macros {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface Per100g {
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
}

export interface DailyTarget extends Macros {
  id: string
  user_id: string
  effective_from: string
  notes: string | null
  created_at: string
}

export interface Food extends Per100g {
  id: string
  user_id: string
  name: string
  brand: string | null
  default_grams: number | null
  use_count: number
  last_used_at: string | null
  created_at: string
}

export interface FoodLog extends Macros, Partial<Per100g> {
  id: string
  user_id: string
  log_date: string
  meal: Meal
  food_id: string | null
  label: string
  grams: number | null
  source: 'manual' | 'chat' | 'photo' | 'url' | 'import'
  note: string | null
  created_at: string
}
