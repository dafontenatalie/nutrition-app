// Phase 4 chat: the AI only interprets the message (ask function). Everything here is plain code:
// matching foods, grams for a goal, what's left today.
import { callFunction } from './functions'
import { offBrand, offName, offToExtraction, searchProducts } from './off'
import { per100FromExtraction, scalePer100g, sumMacros } from './nutrition'
import type { AskResult, Estimate100, Food, Macros, Nutrient, Per100g } from './types'

export const askAi = (message: string, date: string) => callFunction<AskResult>('ask', { message, date })

const NUTRIENT_KEY: Record<Nutrient, keyof Per100g> = {
  kcal: 'kcal_100g',
  protein: 'protein_100g',
  carbs: 'carbs_100g',
  fat: 'fat_100g',
}

export const fromEstimate = (e: Estimate100): Per100g => ({
  kcal_100g: e.kcal,
  protein_100g: e.protein_g,
  carbs_100g: e.carbs_g,
  fat_100g: e.fat_g,
})

export const per100Of = (f: Food): Per100g => ({
  kcal_100g: f.kcal_100g,
  protein_100g: f.protein_100g,
  carbs_100g: f.carbs_100g,
  fat_100g: f.fat_100g,
})

/** Grams of a food that give `amount` of a nutrient (rounded to 5 g), or null if the food has none of it. */
export function gramsForGoal(per100: Per100g, nutrient: Nutrient, amount: number): number | null {
  const per = per100[NUTRIENT_KEY[nutrient]]
  if (!(per > 0) || !(amount > 0)) return null
  return Math.max(5, Math.round((amount / per) * 100 / 5) * 5)
}

/** Target minus eaten, per macro (negative = over). */
export function remaining(target: Macros, eaten: Macros): Macros {
  return {
    kcal: target.kcal - eaten.kcal,
    protein_g: target.protein_g - eaten.protein_g,
    carbs_g: target.carbs_g - eaten.carbs_g,
    fat_g: target.fat_g - eaten.fat_g,
  }
}

/** One food from the chat, resolved to per-100 g values the user can check before logging. */
export interface ChatItem {
  key: string
  name: string
  brand: string | null
  grams: number | null
  gramsEstimated: boolean
  amountText: string | null
  per100: Per100g | null
  source: 'saved' | 'open_food_facts' | 'estimate' | 'none'
  food: Food | null
}

type MaybePer100 = { [K in keyof Per100g]: number | null } | null
const bothSidesFound = (per100: MaybePer100): per100 is Per100g => !!per100 && Object.values(per100).every(v => v !== null)

/** Saved food → Open Food Facts (only for branded products) → the AI's estimate. */
export async function resolveItem(
  item: AskResult['items'][number],
  foods: Food[],
  search: typeof searchProducts = searchProducts,
): Promise<ChatItem> {
  const base = {
    key: crypto.randomUUID(),
    name: item.name,
    brand: item.brand,
    grams: item.grams,
    gramsEstimated: item.grams_estimated,
    amountText: item.amount_text,
  }
  const saved = item.saved_food ? foods.find(f => f.id === item.saved_food) : undefined
  if (saved) {
    return { ...base, name: saved.name, brand: saved.brand, grams: item.grams ?? saved.default_grams, per100: per100Of(saved), source: 'saved', food: saved }
  }
  if (item.brand) {
    const hits = await search(`${item.name} ${item.brand}`).catch(() => [])
    for (const p of hits.slice(0, 5)) {
      const { per100 } = per100FromExtraction(offToExtraction(p))
      if (bothSidesFound(per100)) {
        return { ...base, name: offName(p) || item.name, brand: offBrand(p) ?? item.brand, per100, source: 'open_food_facts', food: null }
      }
    }
  }
  if (item.estimate_per_100g) return { ...base, per100: fromEstimate(item.estimate_per_100g), source: 'estimate', food: null }
  return { ...base, per100: null, source: 'none', food: null }
}

export function chatTotals(items: ChatItem[]): Macros {
  return sumMacros(items.filter(i => i.per100 && i.grams).map(i => scalePer100g(i.per100!, i.grams!)))
}

/** Meal from the time of day when the message doesn't name one. */
export function mealForTime(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60
  if (h < 10.5) return 'breakfast' as const
  if (h < 12.5) return 'morning_snack' as const
  if (h < 16) return 'lunch' as const
  if (h < 19.5) return 'afternoon_snack' as const
  return 'dinner' as const
}
