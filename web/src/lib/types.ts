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

/** Optional per-meal targets, versioned with their daily target. */
export type MealTargets = Partial<Record<Meal, Macros>>

export interface DailyTarget extends Macros {
  meals?: MealTargets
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
  /** 'recipe' foods are built from recipe_items; their per-100 g values are recalculated on save. */
  kind: 'product' | 'recipe'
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

/** Garmin daily totals (phase 4). Today's row is partial until the day ends. */
export interface DailyActivity {
  activity_date: string
  resting_kcal: number | null
  active_kcal: number | null
  total_kcal: number | null
  steps: number | null
  intensity_minutes_moderate: number | null
  intensity_minutes_vigorous: number | null
  synced_at: string
}

/** A Garmin workout. */
export interface Activity {
  id: string
  external_id: string
  activity_date: string
  started_at: string | null
  name: string
  activity_type: string | null
  duration_s: number | null
  kcal: number | null
}

export type Nutrient = 'kcal' | 'protein' | 'carbs' | 'fat'

export interface Estimate100 {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

/** What the ask function understood (the AI interprets; the app calculates). */
export interface AskResult {
  intent: 'log' | 'amount_for_goal' | 'remaining' | 'other'
  meal: Meal | null
  items: {
    name: string
    brand: string | null
    saved_food: string | null
    grams: number | null
    grams_estimated: boolean
    amount_text: string | null
    estimate_per_100g: Estimate100 | null
  }[]
  goal: {
    food_name: string
    saved_food: string | null
    nutrient: Nutrient
    amount: number
    estimate_per_100g: Estimate100 | null
  } | null
  reply: string | null
}

export interface RecipeItem {
  id: string
  recipe_id: string
  ingredient_id: string
  grams: number
  position: number
}
