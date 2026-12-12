import type { Macros, Per100g } from './types'

const round1 = (n: number) => Math.round(n * 10) / 10

/** Scale per-100 g values to a portion. This is the only place macros are calculated. */
export function scalePer100g(per100: Per100g, grams: number): Macros {
  if (!Number.isFinite(grams) || grams <= 0) return { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
  const f = grams / 100
  return {
    kcal: round1(per100.kcal_100g * f),
    protein_g: round1(per100.protein_100g * f),
    carbs_g: round1(per100.carbs_100g * f),
    fat_g: round1(per100.fat_100g * f),
  }
}

export function sumMacros(items: Macros[]): Macros {
  const t = items.reduce(
    (a, m) => ({
      kcal: a.kcal + Number(m.kcal),
      protein_g: a.protein_g + Number(m.protein_g),
      carbs_g: a.carbs_g + Number(m.carbs_g),
      fat_g: a.fat_g + Number(m.fat_g),
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
  return { kcal: round1(t.kcal), protein_g: round1(t.protein_g), carbs_g: round1(t.carbs_g), fat_g: round1(t.fat_g) }
}

/** kcal implied by macros (Atwater 4/4/9); used to flag label values that don't add up. */
export function kcalFromMacros(p: Pick<Per100g, 'protein_100g' | 'carbs_100g' | 'fat_100g'>): number {
  return p.protein_100g * 4 + p.carbs_100g * 4 + p.fat_100g * 9
}

/** Parse user input, accepting Spanish decimal commas ("12,5"). Returns NaN for empty/invalid. */
export function parseNumber(input: string): number {
  const s = input.trim().replace(',', '.')
  if (s === '') return NaN
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

export const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString())
