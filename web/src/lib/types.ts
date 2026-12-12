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
  barcode: string | null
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
  source: 'manual' | 'chat' | 'photo' | 'url' | 'import' | 'barcode' | 'food_db'
  note: string | null
  created_at: string
}

/** What the extract-nutrition function read from a label or page (values as printed). */
export interface Extraction {
  found: boolean
  name: string | null
  brand: string | null
  basis: 'per_100g' | 'per_100ml' | 'per_serving'
  serving_size_g: number | null
  serving_label: string | null
  energy_kcal: number | null
  energy_kj: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  fiber_g: number | null
  sugar_g: number | null
  salt_g: number | null
  confidence: 'high' | 'medium' | 'low'
  notes: string | null
}

export interface Extras100g {
  fiber_100g: number | null
  sugar_100g: number | null
  salt_100g: number | null
}
