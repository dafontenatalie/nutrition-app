import { supabase } from './supabase'
import { scalePer100g } from './nutrition'
import type { DailyTarget, Food, FoodLog, Macros, Meal, Per100g } from './types'

const num = (v: unknown) => (v === null || v === undefined ? v : Number(v))

function normalizeTarget(r: DailyTarget): DailyTarget {
  return { ...r, kcal: Number(r.kcal), protein_g: Number(r.protein_g), carbs_g: Number(r.carbs_g), fat_g: Number(r.fat_g) }
}

function normalizeFood(r: Food): Food {
  return {
    ...r,
    kcal_100g: Number(r.kcal_100g),
    protein_100g: Number(r.protein_100g),
    carbs_100g: Number(r.carbs_100g),
    fat_100g: Number(r.fat_100g),
    default_grams: num(r.default_grams) as number | null,
  }
}

function normalizeLog(r: FoodLog): FoodLog {
  return {
    ...r,
    grams: num(r.grams) as number | null,
    kcal: Number(r.kcal),
    protein_g: Number(r.protein_g),
    carbs_g: Number(r.carbs_g),
    fat_g: Number(r.fat_g),
    kcal_100g: num(r.kcal_100g) as number | undefined,
    protein_100g: num(r.protein_100g) as number | undefined,
    carbs_100g: num(r.carbs_100g) as number | undefined,
    fat_100g: num(r.fat_100g) as number | undefined,
  }
}

// ---------- targets ----------

/** The target in force on `date`: newest row with effective_from <= date. */
export async function fetchTargetFor(date: string): Promise<DailyTarget | null> {
  const { data, error } = await supabase
    .from('daily_targets')
    .select('*')
    .lte('effective_from', date)
    .order('effective_from', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data ? normalizeTarget(data as DailyTarget) : null
}

export async function fetchTargetHistory(): Promise<DailyTarget[]> {
  const { data, error } = await supabase
    .from('daily_targets')
    .select('*')
    .order('effective_from', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data as DailyTarget[]).map(normalizeTarget)
}

/** Targets are append-only: saving always inserts a new dated row. */
export async function insertTarget(effectiveFrom: string, t: Macros): Promise<void> {
  const { error } = await supabase.from('daily_targets').insert({ effective_from: effectiveFrom, ...t })
  if (error) throw error
}

// ---------- foods ----------

/** The whole personal library (small), most recently used first. Searched client-side. */
export async function fetchFoods(): Promise<Food[]> {
  const { data, error } = await supabase
    .from('foods')
    .select('*')
    .order('last_used_at', { ascending: false, nullsFirst: false })
    .order('name')
    .limit(1000)
  if (error) throw error
  return (data as Food[]).map(normalizeFood)
}

const samePer100 = (a: Per100g, b: Per100g) =>
  a.kcal_100g === b.kcal_100g &&
  a.protein_100g === b.protein_100g &&
  a.carbs_100g === b.carbs_100g &&
  a.fat_100g === b.fat_100g

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// ---------- logs ----------

export async function fetchLogs(date: string): Promise<FoodLog[]> {
  const { data, error } = await supabase
    .from('food_logs')
    .select('*')
    .eq('log_date', date)
    .order('created_at')
  if (error) throw error
  return (data as FoodLog[]).map(normalizeLog)
}

export interface LogInput {
  date: string
  meal: Meal
  name: string
  grams: number
  per100: Per100g
  /** Food picked from the library, if any. */
  food: Food | null
}

/**
 * New log: reuse the picked food (or an existing food with the same name), else create one.
 * If the per-100 g values were changed, the saved food is updated for next time.
 * Macros are calculated here (code), then stored on the log as a snapshot.
 */
export async function createLog(input: LogInput, library: Food[]): Promise<void> {
  const name = input.name.trim()
  let food = input.food ?? library.find(f => !f.brand && sameName(f.name, name)) ?? null

  if (food) {
    if (!samePer100(food, input.per100)) {
      const { error } = await supabase.from('foods').update(input.per100).eq('id', food.id)
      if (error) throw error
    }
  } else {
    const { data, error } = await supabase
      .from('foods')
      .insert({ name, ...input.per100, default_grams: input.grams, source: 'manual' })
      .select()
      .single()
    if (error) throw error
    food = normalizeFood(data as Food)
  }

  const macros = scalePer100g(input.per100, input.grams)
  const { error } = await supabase.from('food_logs').insert({
    log_date: input.date,
    meal: input.meal,
    food_id: food.id,
    label: input.food ? food.name : name,
    grams: input.grams,
    ...input.per100,
    ...macros,
    source: 'manual',
  })
  if (error) throw error
}

/** Edit only changes the log entry (its own snapshot), never the saved food. */
export async function updateLog(id: string, input: Omit<LogInput, 'food' | 'date'>): Promise<void> {
  const macros = scalePer100g(input.per100, input.grams)
  const { error } = await supabase
    .from('food_logs')
    .update({ meal: input.meal, label: input.name.trim(), grams: input.grams, ...input.per100, ...macros })
    .eq('id', id)
  if (error) throw error
}

export async function deleteLog(id: string): Promise<void> {
  const { error } = await supabase.from('food_logs').delete().eq('id', id)
  if (error) throw error
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return 'Something went wrong'
}
