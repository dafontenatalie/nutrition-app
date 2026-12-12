import type { Extraction, Extras100g, Macros, Per100g } from './types'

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

const KJ_PER_KCAL = 4.184

/** kcal as printed, or derived from kJ when only kJ is printed. */
export function kcalOf(ex: Pick<Extraction, 'energy_kcal' | 'energy_kj'>): number | null {
  if (ex.energy_kcal != null) return ex.energy_kcal
  if (ex.energy_kj != null) return ex.energy_kj / KJ_PER_KCAL
  return null
}

export interface ConvertedExtraction {
  /** null when values are per serving and the serving weight is unknown. */
  per100: { [K in keyof Per100g]: number | null } | null
  extras: Extras100g
  needsServingGrams: boolean
}

/**
 * Turn values read from a label/page into per-100 g values.
 * per_100ml is treated as per 100 g (close enough for most drinks; the UI says so).
 * Per-serving values need the serving weight: from the label, or `servingGrams` typed by the user.
 */
export function per100FromExtraction(ex: Extraction, servingGrams?: number): ConvertedExtraction {
  const grams = servingGrams ?? ex.serving_size_g ?? null
  const factor = ex.basis === 'per_serving' ? (grams && grams > 0 ? 100 / grams : null) : 1
  if (factor === null) {
    return { per100: null, extras: { fiber_100g: null, sugar_100g: null, salt_100g: null }, needsServingGrams: true }
  }
  const scale = (v: number | null, digits = 1) => {
    if (v == null) return null
    const p = 10 ** digits
    return Math.round(v * factor * p) / p
  }
  const kcal = kcalOf(ex)
  return {
    per100: {
      kcal_100g: kcal == null ? null : Math.round(kcal * factor * 10) / 10,
      protein_100g: scale(ex.protein_g),
      carbs_100g: scale(ex.carbs_g),
      fat_100g: scale(ex.fat_g),
    },
    extras: { fiber_100g: scale(ex.fiber_g), sugar_100g: scale(ex.sugar_g), salt_100g: scale(ex.salt_g, 2) },
    needsServingGrams: false,
  }
}
