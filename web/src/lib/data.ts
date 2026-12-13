import type { BurnPlan } from './burnPlan'
import { supabase } from './supabase'
import { scalePer100g, sumMacros } from './nutrition'
import type { Activity, DailyActivity, DailyTarget, MealTargets, Extras100g, Food, FoodLog, Macros, Meal, Per100g, RecipeItem } from './types'

const num = (v: unknown) => (v === null || v === undefined ? v : Number(v))

type TargetRow = DailyTarget & { daily_target_meals?: (Macros & { meal: Meal })[] }
const macrosOf = (r: Macros): Macros => ({ kcal: Number(r.kcal), protein_g: Number(r.protein_g), carbs_g: Number(r.carbs_g), fat_g: Number(r.fat_g) })

function normalizeTarget(r: TargetRow): DailyTarget {
  const { daily_target_meals, ...rest } = r
  const meals: MealTargets = {}
  for (const m of daily_target_meals ?? []) meals[m.meal] = macrosOf(m)
  return { ...rest, ...macrosOf(r), meals }
}
const TARGET_SELECT = '*, daily_target_meals(meal, kcal, protein_g, carbs_g, fat_g)'

function normalizeFood(r: Food): Food {
  return {
    ...r,
    kcal_100g: Number(r.kcal_100g),
    protein_100g: Number(r.protein_100g),
    carbs_100g: Number(r.carbs_100g),
    fat_100g: Number(r.fat_100g),
    default_grams: num(r.default_grams) as number | null,
    kind: r.kind ?? 'product',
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
    .select(TARGET_SELECT)
    .lte('effective_from', date)
    .order('effective_from', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data ? normalizeTarget(data as TargetRow) : null
}

export async function fetchTargetHistory(): Promise<DailyTarget[]> {
  const { data, error } = await supabase
    .from('daily_targets')
    .select(TARGET_SELECT)
    .order('effective_from', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data as TargetRow[]).map(normalizeTarget)
}

/** Targets are append-only: saving always inserts a new dated row (plus its per-meal rows, if any). */
export async function insertTarget(effectiveFrom: string, t: Macros, meals: MealTargets = {}): Promise<void> {
  const { data, error } = await supabase.from('daily_targets').insert({ effective_from: effectiveFrom, ...t }).select('id').single()
  if (error) throw error
  const rows = Object.entries(meals).map(([meal, m]) => ({ target_id: data.id, meal, ...m }))
  if (rows.length) {
    const { error: e2 } = await supabase.from('daily_target_meals').insert(rows)
    if (e2) throw e2
  }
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

/** Where a new food's values came from (phase 3: label photo or web page). */
export interface FoodOrigin {
  kind: 'manual' | 'label_photo' | 'url' | 'open_food_facts' | 'ai_estimate'
  /** How the user found it; decides food_logs.source. */
  via?: 'barcode' | 'search' | 'chat'
  barcode?: string | null
  brand?: string | null
  sourceUrl?: string | null
  labelImagePath?: string | null
  extras?: Extras100g
}

export interface LogInput {
  date: string
  meal: Meal
  name: string
  grams: number
  per100: Per100g
  /** Food picked from the library, if any. */
  food: Food | null
  origin?: FoodOrigin
}

function logSource(o: FoodOrigin) {
  if (o.via === 'chat') return 'chat'
  if (o.via === 'barcode') return 'barcode'
  if (o.kind === 'open_food_facts') return 'food_db'
  return ({ manual: 'manual', label_photo: 'photo', url: 'url', ai_estimate: 'chat' } as const)[o.kind]
}
const sameBrand = (a: string | null | undefined, b: string | null | undefined) => sameName(a ?? '', b ?? '')

/**
 * New log: reuse the picked food (or an existing food with the same name), else create one.
 * If the per-100 g values were changed, the saved food is updated for next time.
 * Macros are calculated here (code), then stored on the log as a snapshot.
 */
export async function createLog(input: LogInput, library: Food[]): Promise<void> {
  const name = input.name.trim()
  const origin = input.origin ?? { kind: 'manual' }
  const brand = origin.brand?.trim() || null
  const barcode = origin.barcode?.trim() || null
  let food =
    input.food ??
    (barcode ? library.find(f => f.barcode === barcode) : undefined) ??
    library.find(f => sameName(f.name, name) && sameBrand(f.brand, brand)) ??
    null

  if (food) {
    const changes = {
      ...(samePer100(food, input.per100) ? {} : input.per100),
      // remember a newly scanned barcode on an existing food, so the next scan finds it offline
      ...(barcode && !food.barcode ? { barcode } : {}),
    }
    if (Object.keys(changes).length > 0) {
      const { error } = await supabase.from('foods').update(changes).eq('id', food.id)
      if (error) throw error
    }
  } else {
    const { data, error } = await supabase
      .from('foods')
      .insert({
        name,
        brand,
        barcode,
        ...input.per100,
        ...(origin.extras ?? {}),
        default_grams: input.grams,
        source: origin.kind,
        source_url: origin.sourceUrl ?? null,
        label_image_path: origin.labelImagePath ?? null,
      })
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
    source: logSource(origin),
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

// ---------- week ----------

export interface DayTotal {
  date: string
  eaten: Macros
  /** Target in force that day (newest effective_from <= date), or null. */
  target: Macros | null
}

/** Eaten totals and targets for each date (summed here from the logs; read-only). */
export async function fetchDayTotals(dates: string[]): Promise<DayTotal[]> {
  const from = dates[0]
  const to = dates[dates.length - 1]
  const [logs, targets] = await Promise.all([
    supabase.from('food_logs').select('log_date, kcal, protein_g, carbs_g, fat_g').gte('log_date', from).lte('log_date', to),
    fetchTargetHistory(),
  ])
  if (logs.error) throw logs.error
  const rows = (logs.data ?? []) as (Macros & { log_date: string })[]
  return dates.map(date => {
    const t = targets.find(x => x.effective_from <= date)
    return {
      date,
      eaten: sumMacros(rows.filter(r => r.log_date === date).map(macrosOf)),
      target: t ? macrosOf(t) : null,
    }
  })
}

// ---------- profile ----------

export async function fetchDisplayName(): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('display_name').maybeSingle()
  if (error) throw error
  return data?.display_name?.trim() || null
}

/** Daily burn goal (informational). Null when unset or before the column's migration is applied. */
/** Foods you log most often in this meal (last 120 days), most frequent first. */
export async function fetchFrequentFoodIds(meal: Meal, limit = 8): Promise<string[]> {
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('food_logs')
    .select('food_id')
    .eq('meal', meal)
    .gte('log_date', since)
    .not('food_id', 'is', null)
    .limit(1000)
  if (error) return []
  const counts = new Map<string, number>()
  for (const r of data ?? []) counts.set(r.food_id as string, (counts.get(r.food_id as string) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id)
}

/** All burn plans (a handful of rows; one per adjustment week). */
export async function fetchBurnPlans(): Promise<BurnPlan[]> {
  const { data, error } = await supabase
    .from('burn_plans')
    .select('starts_on,total_kcal,active_kcal,total_step_kcal,active_step_kcal,total_max_kcal,active_max_kcal')
    .order('starts_on')
  if (error) return []
  return (data ?? []) as BurnPlan[]
}

/** Save a plan for its week (replaces one already starting that Monday). */
export async function saveBurnPlan(plan: BurnPlan): Promise<void> {
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) throw new Error('Not signed in')
  const { error } = await supabase
    .from('burn_plans')
    .upsert({ ...plan, user_id: u.user.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id,starts_on' })
  if (error) throw error
}

/** Garmin total and active kcal per date (days without data are absent). */
export async function fetchActivityByDate(dates: string[]): Promise<Record<string, { total: number | null; active: number | null }>> {
  const { data, error } = await supabase.from('daily_activity').select('activity_date,total_kcal,active_kcal').in('activity_date', dates)
  if (error) return {}
  return Object.fromEntries(
    (data ?? []).map(r => [r.activity_date as string, { total: r.total_kcal == null ? null : Number(r.total_kcal), active: r.active_kcal == null ? null : Number(r.active_kcal) }]),
  )
}

/** Daily totals since `from` (for "use my average"). */
export async function fetchActivitySince(from: string): Promise<{ activity_date: string; total_kcal: number | null; active_kcal: number | null }[]> {
  const { data, error } = await supabase.from('daily_activity').select('activity_date,total_kcal,active_kcal').gte('activity_date', from)
  if (error) throw error
  return data ?? []
}

export async function fetchBurnGoal(): Promise<number | null> {
  const { data, error } = await supabase.from('profiles').select('burn_goal_kcal').maybeSingle()
  if (error) return null
  return (data as { burn_goal_kcal: number | null } | null)?.burn_goal_kcal ?? null
}

export async function saveBurnGoal(kcal: number | null): Promise<void> {
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) throw new Error('Not signed in')
  const { error } = await supabase.from('profiles').update({ burn_goal_kcal: kcal }).eq('user_id', u.user.id)
  if (error) throw error
}

// ---------- activity (Garmin) ----------

/** Garmin total burned per date (missing days are absent). Optional: empty when Garmin isn't set up. */
export async function fetchBurnedByDate(dates: string[]): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('daily_activity').select('activity_date,total_kcal').in('activity_date', dates)
  if (error) return {}
  return Object.fromEntries((data ?? []).filter(r => r.total_kcal != null).map(r => [r.activity_date as string, Number(r.total_kcal)]))
}

export async function fetchActivity(date: string): Promise<{ day: DailyActivity | null; workouts: Activity[] }> {
  const [day, workouts] = await Promise.all([
    supabase.from('daily_activity').select('*').eq('activity_date', date).maybeSingle(),
    supabase.from('activities').select('*').eq('activity_date', date).order('started_at'),
  ])
  if (day.error) throw day.error
  if (workouts.error) throw workouts.error
  return { day: (day.data as DailyActivity | null) ?? null, workouts: (workouts.data as Activity[]) ?? [] }
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return 'Something went wrong'
}


// ---------- library: products and recipes ----------

export interface FoodInput {
  name: string
  brand: string | null
  per100: Per100g
  /** One portion, in grams (optional). */
  defaultGrams: number | null
}

export async function createFood(input: FoodInput): Promise<Food> {
  const { data, error } = await supabase
    .from('foods')
    .insert({ name: input.name.trim(), brand: input.brand?.trim() || null, ...input.per100, default_grams: input.defaultGrams, source: 'manual' })
    .select()
    .single()
  if (error) throw error
  return normalizeFood(data as Food)
}

export async function updateFood(id: string, input: FoodInput): Promise<void> {
  const { error } = await supabase
    .from('foods')
    .update({ name: input.name.trim(), brand: input.brand?.trim() || null, ...input.per100, default_grams: input.defaultGrams })
    .eq('id', id)
  if (error) throw error
}

/** Logs that used the food keep their values; a food used in a recipe can't be deleted. */
export async function deleteFood(id: string): Promise<void> {
  const { error } = await supabase.from('foods').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') throw new Error('This product is used in a recipe. Remove it from the recipe first.')
    throw error
  }
}

export async function fetchRecipeItems(): Promise<RecipeItem[]> {
  const { data, error } = await supabase.from('recipe_items').select('*').order('position').limit(5000)
  if (error) throw error
  return (data as RecipeItem[]).map(r => ({ ...r, grams: Number(r.grams) }))
}

export interface RecipeInput {
  name: string
  items: { ingredientId: string; grams: number }[]
  per100: Per100g
  servingGrams: number | null
}

/** Saves the recipe as a food (values per 100 g already calculated) and replaces its ingredients. */
export async function saveRecipe(id: string | null, input: RecipeInput): Promise<Food> {
  const row = { name: input.name.trim(), ...input.per100, default_grams: input.servingGrams, kind: 'recipe', source: 'manual' }
  let recipeId = id
  if (recipeId) {
    const { error } = await supabase.from('foods').update(row).eq('id', recipeId)
    if (error) throw error
    const { error: delErr } = await supabase.from('recipe_items').delete().eq('recipe_id', recipeId)
    if (delErr) throw delErr
  } else {
    const { data, error } = await supabase.from('foods').insert(row).select('id').single()
    if (error) throw error
    recipeId = (data as { id: string }).id
  }
  const { error } = await supabase
    .from('recipe_items')
    .insert(input.items.map((it, position) => ({ recipe_id: recipeId, ingredient_id: it.ingredientId, grams: it.grams, position })))
  if (error) throw error
  const { data: saved, error: readErr } = await supabase.from('foods').select('*').eq('id', recipeId).single()
  if (readErr) throw readErr
  return normalizeFood(saved as Food)
}
